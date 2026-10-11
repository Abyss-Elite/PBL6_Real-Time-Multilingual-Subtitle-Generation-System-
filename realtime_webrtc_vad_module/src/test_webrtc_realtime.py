import sounddevice as sd
import webrtcvad
import queue
import time

DEVICE = 1
SAMPLE_RATE = 16000
CHANNELS = 1

FRAME_DURATION_MS = 10
FRAME_SIZE = int(SAMPLE_RATE * FRAME_DURATION_MS / 1000)

VAD_MODE = 0

audio_queue = queue.Queue()

vad = webrtcvad.Vad(VAD_MODE)


def audio_callback(indata, frames, time_info, status):
    if status:
        print("Audio status:", status)

    audio_queue.put(indata.copy().tobytes())


print("=" * 60)
print("WEBRTC VAD - REALTIME TEST")
print("=" * 60)

print(f"Device      : {DEVICE}")
print(f"Sample rate : {SAMPLE_RATE} Hz")
print(f"Frame       : {FRAME_DURATION_MS} ms")
print(f"VAD mode    : {VAD_MODE}")
print()
print("Nói vào microphone.")
print("Nhấn Ctrl+C để dừng.")
print()

last_state = None

try:
    with sd.InputStream(
        device=DEVICE,
        samplerate=SAMPLE_RATE,
        channels=CHANNELS,
        dtype="int16",
        blocksize=FRAME_SIZE,
        callback=audio_callback,
    ):
        while True:
            frame = audio_queue.get()

            is_speech = vad.is_speech(
                frame,
                SAMPLE_RATE
            )

            if is_speech:
                state = "SPEECH"
            else:
                state = "NO SPEECH"

            if state != last_state:
                timestamp = time.strftime("%H:%M:%S")
                print(f"[{timestamp}] {state}")
                last_state = state

except KeyboardInterrupt:
    print()
    print("Đã dừng VAD.")