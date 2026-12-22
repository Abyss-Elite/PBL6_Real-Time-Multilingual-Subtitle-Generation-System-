import argparse
import queue
import signal
import sys
import time
import wave
from collections import deque
from pathlib import Path

import numpy as np
import sounddevice as sd
import webrtcvad


# ============================================================
# AUDIO CONFIGURATION
# ============================================================

SAMPLE_RATE = 16000
CHANNELS = 1

FRAME_MS = 10
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000
FRAME_BYTES = FRAME_SAMPLES * 2  # int16 mono


# ============================================================
# REALTIME SEGMENTATION PARAMETERS
# ============================================================

PRE_ROLL_MS = 200
END_SILENCE_MS = 700
MIN_SPEECH_MS = 300
POST_PAD_MS = 100

PRE_ROLL_FRAMES = PRE_ROLL_MS // FRAME_MS
END_SILENCE_FRAMES = END_SILENCE_MS // FRAME_MS
MIN_SPEECH_FRAMES = MIN_SPEECH_MS // FRAME_MS
POST_PAD_FRAMES = POST_PAD_MS // FRAME_MS


class RealtimeVADRecorder:

    def __init__(
        self,
        output_dir: Path,
        aggressiveness: int = 0,
        device=None,
        on_segment=None,
        save_merged: bool = True,
        show_status: bool = True,
        end_silence_ms: int = END_SILENCE_MS,
        max_segment_seconds=None,
    ):
        if end_silence_ms < FRAME_MS:
            raise ValueError("end_silence_ms must be at least one frame.")
        if max_segment_seconds is not None and max_segment_seconds < MIN_SPEECH_MS / 1000:
            raise ValueError("max_segment_seconds must be at least MIN_SPEECH_MS / 1000.")
        self.on_segment = on_segment
        self.save_merged = save_merged
        self.show_status = show_status
        self.end_silence_frames = max(1, end_silence_ms // FRAME_MS)
        self.max_segment_frames = (
            max(1, int(max_segment_seconds * 1000 / FRAME_MS))
            if max_segment_seconds is not None else None
        )
        # ----------------------------------------------------
        # Output directories
        # ----------------------------------------------------

        self.output_dir = Path(output_dir)

        self.segments_dir = self.output_dir / "segments"

        self.segments_dir.mkdir(
            parents=True,
            exist_ok=True,
        )

        # ----------------------------------------------------
        # WebRTC VAD
        # ----------------------------------------------------

        self.vad = webrtcvad.Vad(aggressiveness)

        self._aggressiveness = aggressiveness

        # ----------------------------------------------------
        # Microphone device
        # ----------------------------------------------------

        self.device = device

        # ----------------------------------------------------
        # Audio queue
        # ----------------------------------------------------

        self.audio_queue = queue.Queue(
            maxsize=300
        )

        self.stop_event = False

        # ----------------------------------------------------
        # Segmentation state
        # ----------------------------------------------------

        self.pre_buffer = deque(
            maxlen=PRE_ROLL_FRAMES
        )

        self.segment_frames = []

        # A short tail after a forced cut is speech continuation, not new noise.
        self.segment_continues_speech = False
        self.next_frame_continues_speech = False

        self.in_speech = False

        self.speech_frames = 0

        self.silence_frames = 0

        self.segment_index = 0

        self.current_segment_start = None
        self.total_frames = 0
        self.last_segment_start_ms = 0
        self.last_segment_end_ms = 0

        self.total_speech_time = 0.0

        # Each item is:
        # [
        #     frame_bytes,
        #     frame_bytes,
        #     ...
        # ]
        self.saved_segments = []

    # ========================================================
    # AUDIO CALLBACK
    # ========================================================

    def audio_callback(
        self,
        indata,
        frames,
        time_info,
        status,
    ):

        if status:
            print(
                f"\n[Audio] {status}",
                file=sys.stderr,
            )

        # WebRTC requires exactly 10 ms frame
        if frames != FRAME_SAMPLES:
            return

        # Convert microphone data to int16 mono PCM bytes
        pcm = np.asarray(
            indata[:, 0],
            dtype=np.int16,
        ).tobytes()

        try:

            self.audio_queue.put_nowait(pcm)

        except queue.Full:

            print(
                "\n[WARNING] Audio queue is full; "
                "dropping one frame.",
                file=sys.stderr,
            )

    # ========================================================
    # WEBRTC VAD
    # ========================================================

    def is_speech(self, pcm: bytes) -> bool:

        if len(pcm) != FRAME_BYTES:
            return False

        return self.vad.is_speech(
            pcm,
            SAMPLE_RATE,
        )

    # ========================================================
    # SAVE WAV
    # ========================================================

    def save_wav(
        self,
        frames,
        path: Path,
    ):

        audio = b"".join(frames)

        with wave.open(
            str(path),
            "wb",
        ) as wf:

            wf.setnchannels(CHANNELS)

            wf.setsampwidth(2)  # int16

            wf.setframerate(SAMPLE_RATE)

            wf.writeframes(audio)

    # ========================================================
    # FINALIZE CURRENT SEGMENT
    # ========================================================

    def finalize_segment(self):

        if not self.segment_frames:
            return

        # ----------------------------------------------------
        # Ignore segments that are too short
        # ----------------------------------------------------

        if self.speech_frames < MIN_SPEECH_FRAMES and not self.segment_continues_speech:

            self.segment_frames.clear()

            self.speech_frames = 0

            self.silence_frames = 0

            self.in_speech = False

            self.current_segment_start = None
            self.segment_continues_speech = False

            return

        # ----------------------------------------------------
        # Remove excessive trailing silence
        # Keep only POST_PAD_MS
        # ----------------------------------------------------

        remove_count = max(0, self.silence_frames - POST_PAD_FRAMES)
        if remove_count > 0:

            self.segment_frames = self.segment_frames[:-remove_count]

        end_frame = max(0, self.total_frames - remove_count)
        start_frame = max(0, end_frame - len(self.segment_frames))
        self.last_segment_start_ms = start_frame * FRAME_MS
        self.last_segment_end_ms = end_frame * FRAME_MS

        # ----------------------------------------------------
        # Create segment filename
        # ----------------------------------------------------

        self.segment_index += 1

        filename = (
            f"segment_{self.segment_index:03d}.wav"
        )

        path = self.segments_dir / filename

        # ----------------------------------------------------
        # Save individual segment
        # ----------------------------------------------------

        self.save_wav(
            self.segment_frames,
            path,
        )

        # ----------------------------------------------------
        # Save frames for merged speech_only.wav
        # ----------------------------------------------------

        if self.save_merged:
            self.saved_segments.append(list(self.segment_frames))

        # ----------------------------------------------------
        # Calculate duration
        # ----------------------------------------------------

        duration = (
            len(self.segment_frames)
            * FRAME_MS
            / 1000
        )

        self.total_speech_time += duration

        print(
            f"\n[SAVED] {filename} | "
            f"duration={duration:.2f}s | "
            f"speech_frames={self.speech_frames}"
        )

        # ----------------------------------------------------
        # Reset current segment state
        # ----------------------------------------------------

        self.segment_frames.clear()

        self.speech_frames = 0

        self.silence_frames = 0

        self.in_speech = False

        self.current_segment_start = None

        # Only notify after the WAV is closed and segmentation state is reset.
        self.segment_continues_speech = False
        # This callback should enqueue the path, never run inference here.
        if self.on_segment is not None:
            self.on_segment(path)

    # ========================================================
    # PROCESS ONE AUDIO FRAME
    # ========================================================

    def process_frame(
        self,
        pcm: bytes,
    ):

        self.total_frames += 1

        speech = self.is_speech(pcm)

        # ====================================================
        # CURRENTLY NOT IN SPEECH
        # ====================================================

        if not self.in_speech:

            continues_speech = self.next_frame_continues_speech and speech
            self.next_frame_continues_speech = False

            # Always maintain pre-roll buffer.
            # This keeps a small amount of audio
            # before speech begins.
            self.pre_buffer.append(pcm)

            if speech:

                self.in_speech = True
                self.segment_continues_speech = continues_speech

                self.current_segment_start = (
                    time.time()
                )

                # IMPORTANT:
                # Current frame is already inside pre_buffer.
                # Therefore DO NOT append pcm again.
                self.segment_frames = list(
                    self.pre_buffer
                )

                self.speech_frames = 1

                self.silence_frames = 0

            return

        # ====================================================
        # CURRENTLY INSIDE SPEECH SEGMENT
        # ====================================================

        self.segment_frames.append(pcm)

        if speech:

            self.speech_frames += 1

            self.silence_frames = 0

        else:

            self.silence_frames += 1

            # ------------------------------------------------
            # Enough silence -> close segment
            # ------------------------------------------------

            if (
                self.silence_frames
                >= self.end_silence_frames
            ):

                self.finalize_segment()

                self.pre_buffer.clear()

        # A continuous speaker must also produce subtitles periodically.
        if (
            self.in_speech
            and self.max_segment_frames is not None
            and len(self.segment_frames) >= self.max_segment_frames
            and self.speech_frames >= MIN_SPEECH_FRAMES
        ):
            self.finalize_segment()
            self.pre_buffer.clear()
            self.next_frame_continues_speech = speech

    # ========================================================
    # RUN REALTIME RECORDER
    # ========================================================

    def run(self):

        print("=" * 70)

        print(
            "REALTIME WEBRTC VAD RECORDER"
        )

        print("=" * 70)

        print(
            f"Input device      : {self.device}"
        )

        print(
            f"Sample rate       : {SAMPLE_RATE} Hz"
        )

        print(
            f"Frame             : {FRAME_MS} ms"
        )

        print(
            f"Aggressiveness    : "
            f"{self._aggressiveness}"
        )

        print(
            f"Pre-roll          : "
            f"{PRE_ROLL_MS} ms"
        )

        print(
            f"End silence       : "
            f"{self.end_silence_frames * FRAME_MS} ms"
        )

        print(
            f"Min speech        : "
            f"{MIN_SPEECH_MS} ms"
        )

        print(
            f"Post padding      : "
            f"{POST_PAD_MS} ms"
        )

        print(
            f"Output directory  : "
            f"{self.output_dir.resolve()}"
        )

        print()

        print(
            "Speak into the microphone."
        )

        print(
            "Press Ctrl+C to stop."
        )

        print("-" * 70)

        # ----------------------------------------------------
        # Open microphone
        # ----------------------------------------------------

        stream = sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=CHANNELS,
            dtype="int16",
            blocksize=FRAME_SAMPLES,
            callback=self.audio_callback,
            device=self.device,
        )

        with stream:

            while not self.stop_event:

                try:

                    pcm = self.audio_queue.get(
                        timeout=0.2
                    )

                except queue.Empty:

                    continue

                self.process_frame(pcm)

                if self.show_status:
                    state = "SPEECH" if self.in_speech else "NO-SPEECH"
                    print(
                        f"\rVAD: {state:<10} | segments: {self.segment_index}",
                        end="",
                        flush=True,
                    )

        # The microphone is closed now. Process frames captured just before stop.
        while True:
            try:
                pcm = self.audio_queue.get_nowait()
            except queue.Empty:
                break
            self.process_frame(pcm)

        # ----------------------------------------------------
        # Save final segment if user presses Ctrl+C
        # while speaking
        # ----------------------------------------------------

        if self.in_speech:

            self.finalize_segment()

        print("\n")

        # ====================================================
        # CREATE MERGED SPEECH-ONLY FILE
        # ====================================================

        merged_path = (
            self.output_dir
            / "speech_only.wav"
        )

        if self.saved_segments:

            merged_frames = []

            for segment in self.saved_segments:

                merged_frames.extend(
                    segment
                )

            self.save_wav(
                merged_frames,
                merged_path,
            )

            print(
                f"Speech-only file: "
                f"{merged_path.resolve()}"
            )

        elif self.segment_index == 0:

            print(
                "No speech segment detected."
            )

        # ----------------------------------------------------
        # Final information
        # ----------------------------------------------------

        print(
            f"Finished. Saved "
            f"{self.segment_index} "
            f"segment(s)."
        )

        print(
            f"Segments folder: "
            f"{self.segments_dir.resolve()}"
        )

    # ========================================================
    # VAD MODE PROPERTY
    # ========================================================

    @property
    def vad_mode(self):

        return self._aggressiveness

    @vad_mode.setter
    def vad_mode(self, value):
        self.vad.set_mode(value)
        self._aggressiveness = value

    # ========================================================
    # STOP
    # ========================================================

    def stop(self):

        self.stop_event = True


# ============================================================
# MAIN
# ============================================================

def main():

    parser = argparse.ArgumentParser(
        description=(
            "Realtime microphone recorder "
            "using WebRTC VAD."
        )
    )

    # --------------------------------------------------------
    # Output directory
    # --------------------------------------------------------

    parser.add_argument(
        "--output",
        default="output",
        help=(
            "Output directory "
            "(default: output)"
        ),
    )

    # --------------------------------------------------------
    # WebRTC aggressiveness
    # --------------------------------------------------------

    parser.add_argument(
        "--aggressiveness",
        type=int,
        choices=[0, 1, 2, 3],
        default=0,
        help=(
            "WebRTC VAD aggressiveness "
            "(default: 0)"
        ),
    )

    # --------------------------------------------------------
    # Microphone device
    # --------------------------------------------------------

    # parser.add_argument(
    #     "--device",
    #     default=None,
    #     help=(
    #         "Input device name or index. "
    #         "Default: system microphone."
    #     ),
    # )
    parser.add_argument(
            "--device",
            type=int,
            default=1,
            help="Input device index (default: 1)",
        )

    args = parser.parse_args()

    output_dir = Path(
        args.output
    )

    # --------------------------------------------------------
    # Create recorder
    # --------------------------------------------------------

    recorder = RealtimeVADRecorder(
        output_dir=output_dir,
        aggressiveness=args.aggressiveness,
        device=args.device,
    )

    # --------------------------------------------------------
    # Handle Ctrl+C
    # --------------------------------------------------------

    def handle_signal(
        sig,
        frame,
    ):

        print(
            "\n\nStopping..."
        )

        recorder.stop()

    signal.signal(
        signal.SIGINT,
        handle_signal,
    )

    # --------------------------------------------------------
    # Run
    # --------------------------------------------------------

    try:

        recorder.run()

    except sd.PortAudioError as e:

        print(
            "\n[ERROR] Cannot open microphone:"
        )

        print(e)

        print("\nTry:")

        print(
            "  python -m src.tools.audio.list_devices"
        )

        print(
            "Then run again with "
            "--device <index>"
        )

        sys.exit(1)

    except Exception as e:

        print(
            f"\n[ERROR] "
            f"{type(e).__name__}: {e}"
        )

        sys.exit(1)


# ============================================================
# PROGRAM ENTRY
# ============================================================

if __name__ == "__main__":

    main()
