from pathlib import Path
import random

import numpy as np
import pandas as pd
import soundfile as sf


# =========================
# CONFIG
# =========================

PROJECT_ROOT = Path(__file__).resolve().parent.parent

LIBRISPEECH_DIR = PROJECT_ROOT / "data" / "librispeech"
MUSAN_NOISE_DIR = PROJECT_ROOT / "data" / "musan" / "noise"

OUTPUT_DIR = PROJECT_ROOT / "data" / "noisy"

# SNR levels used for noise augmentation
# Higher SNR = less noise
# Lower SNR = more noise
SNR_LEVELS = [20, 10, 5, 0]

# Test with 20 files first
# Set to None later to process the full dataset
MAX_FILES = None

RANDOM_SEED = 42

random.seed(RANDOM_SEED)
np.random.seed(RANDOM_SEED)


# =========================
# FIND FILES
# =========================

def find_audio_files(split_dir):
    """
    Find all LibriSpeech .flac files recursively.
    """
    return list(split_dir.rglob("*.flac"))


def find_noise_files():
    """
    Find all MUSAN noise .wav files.
    """
    return list(MUSAN_NOISE_DIR.rglob("*.wav"))


# =========================
# TRANSCRIPT
# =========================

def load_transcripts(split_dir):
    """
    Read all *.trans.txt files in a LibriSpeech split.

    Return:
        {
            "speaker-chapter-utterance": "transcript"
        }
    """

    transcripts = {}

    for trans_file in split_dir.rglob("*.trans.txt"):

        with open(
            trans_file,
            "r",
            encoding="utf-8"
        ) as f:

            for line in f:

                line = line.strip()

                if not line:
                    continue

                parts = line.split(
                    maxsplit=1
                )

                if len(parts) != 2:
                    continue

                utterance_id, text = parts

                transcripts[utterance_id] = text

    return transcripts


# =========================
# BALANCED SNR
# =========================

def create_balanced_snr_list(num_files):
    """
    Create a balanced SNR list.

    Example:
        20 files
        -> 5 files at 20 dB
        -> 5 files at 10 dB
        -> 5 files at 5 dB
        -> 5 files at 0 dB

    If the number of files is not divisible by
    the number of SNR levels, the remaining files
    are distributed to the first SNR levels.

    The final list is shuffled so that SNR levels
    are randomly distributed throughout the dataset.
    """

    snr_list = []

    num_levels = len(SNR_LEVELS)

    base_count = num_files // num_levels

    remainder = num_files % num_levels

    # Add equal number of samples for every SNR
    for snr in SNR_LEVELS:

        snr_list.extend(
            [snr] * base_count
        )

    # Distribute remaining samples
    for i in range(remainder):

        snr_list.append(
            SNR_LEVELS[i]
        )

    # Randomize the order
    random.shuffle(snr_list)

    return snr_list


# =========================
# MIX NOISE
# =========================

def add_noise(
    clean_audio,
    noise_audio,
    snr_db
):
    """
    Mix noise into clean speech
    at a specified SNR.
    """

    clean_audio = clean_audio.astype(
        np.float32
    )

    noise_audio = noise_audio.astype(
        np.float32
    )

    # ---------------------------------
    # Make noise long enough
    # ---------------------------------

    if len(noise_audio) < len(clean_audio):

        repeat_count = int(
            np.ceil(
                len(clean_audio) /
                len(noise_audio)
            )
        )

        noise_audio = np.tile(
            noise_audio,
            repeat_count
        )

    # ---------------------------------
    # Crop noise if it is longer
    # ---------------------------------

    if len(noise_audio) > len(clean_audio):

        max_start = (
            len(noise_audio) -
            len(clean_audio)
        )

        start = random.randint(
            0,
            max_start
        )

        noise_audio = noise_audio[
            start:start + len(clean_audio)
        ]

    # ---------------------------------
    # Calculate RMS
    # ---------------------------------

    clean_rms = np.sqrt(
        np.mean(
            clean_audio ** 2
        )
    )

    noise_rms = np.sqrt(
        np.mean(
            noise_audio ** 2
        )
    )

    # Avoid division by zero
    if noise_rms == 0:

        return clean_audio

    # ---------------------------------
    # Scale noise according to SNR
    # ---------------------------------

    desired_noise_rms = (
        clean_rms /
        (10 ** (snr_db / 20))
    )

    noise_audio = (
        noise_audio *
        (
            desired_noise_rms /
            noise_rms
        )
    )

    # ---------------------------------
    # Mix clean speech + noise
    # ---------------------------------

    noisy_audio = (
        clean_audio +
        noise_audio
    )

    # ---------------------------------
    # Prevent clipping
    # ---------------------------------

    max_value = np.max(
        np.abs(noisy_audio)
    )

    if max_value > 1:

        noisy_audio = (
            noisy_audio /
            max_value
        )

    return noisy_audio.astype(
        np.float32
    )


# =========================
# PROCESS DATASET
# =========================

def process_split(
    split_name,
    max_files=None
):

    split_dir = (
        LIBRISPEECH_DIR /
        split_name
    )

    output_split_dir = (
        OUTPUT_DIR /
        split_name
    )

    output_split_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    print()
    print("=" * 60)
    print(f"Processing: {split_name}")
    print(f"Input:     {split_dir}")
    print(f"Output:    {output_split_dir}")
    print("=" * 60)

    # =========================
    # FIND AUDIO
    # =========================

    audio_files = find_audio_files(
        split_dir
    )

    print(
        f"Found {len(audio_files)} "
        f"audio files"
    )

    # =========================
    # LOAD TRANSCRIPTS
    # =========================

    transcripts = load_transcripts(
        split_dir
    )

    print(
        f"Found {len(transcripts)} "
        f"transcripts"
    )

    # =========================
    # FIND NOISE
    # =========================

    noise_files = find_noise_files()

    print(
        f"Found {len(noise_files)} "
        f"noise files"
    )

    if not noise_files:

        raise RuntimeError(
            "No MUSAN noise files found!"
        )

    # =========================
    # LIMIT FILES
    # =========================

    if max_files is not None:

        audio_files = audio_files[
            :max_files
        ]

    print(
        f"Files to process: "
        f"{len(audio_files)}"
    )

    # =========================
    # CREATE BALANCED SNR
    # =========================

    snr_list = create_balanced_snr_list(
        len(audio_files)
    )

    print()
    print("SNR distribution:")

    for snr in SNR_LEVELS:

        count = snr_list.count(
            snr
        )

        print(
            f"  {snr:>3} dB : "
            f"{count} files"
        )

    # =========================
    # PROCESS
    # =========================

    metadata = []

    for index, audio_path in enumerate(
        audio_files,
        start=1
    ):

        utterance_id = (
            audio_path.stem
        )

        # -------------------------
        # Check transcript
        # -------------------------

        if (
            utterance_id
            not in transcripts
        ):

            print(
                f"WARNING: transcript "
                f"not found for "
                f"{utterance_id}"
            )

            continue

        # -------------------------
        # Select SNR
        # -------------------------

        snr_db = snr_list[
            index - 1
        ]

        # -------------------------
        # Select noise
        # -------------------------

        noise_path = random.choice(
            noise_files
        )

        # -------------------------
        # Read clean speech
        # -------------------------

        clean_audio, sample_rate = (
            sf.read(
                audio_path,
                dtype="float32"
            )
        )

        # -------------------------
        # Read noise
        # -------------------------

        noise_audio, noise_sample_rate = (
            sf.read(
                noise_path,
                dtype="float32"
            )
        )

        # -------------------------
        # Convert stereo → mono
        # -------------------------

        if clean_audio.ndim > 1:

            clean_audio = np.mean(
                clean_audio,
                axis=1
            )

        if noise_audio.ndim > 1:

            noise_audio = np.mean(
                noise_audio,
                axis=1
            )

        # -------------------------
        # Check sample rate
        # -------------------------

        if (
            noise_sample_rate
            != sample_rate
        ):

            raise ValueError(
                "Sample rate mismatch: "
                f"clean={sample_rate}, "
                f"noise={noise_sample_rate}"
            )

        # -------------------------
        # Add noise
        # -------------------------

        noisy_audio = add_noise(
            clean_audio,
            noise_audio,
            snr_db
        )

        # -------------------------
        # Output filename
        # -------------------------

        output_filename = (
            f"{utterance_id}_"
            f"{snr_db}dB.wav"
        )

        output_path = (
            output_split_dir /
            output_filename
        )

        # -------------------------
        # Save audio
        # -------------------------

        sf.write(
            output_path,
            noisy_audio,
            sample_rate,
            subtype="PCM_16"
        )

        # -------------------------
        # Save metadata
        # -------------------------

        metadata.append(
            {
                "audio": str(
                    output_path.relative_to(
                        PROJECT_ROOT
                    )
                ),
                "text": transcripts[
                    utterance_id
                ],
                "snr": snr_db
            }
        )

        # -------------------------
        # Progress
        # -------------------------

        print(
            f"[{index}/{len(audio_files)}] "
            f"{utterance_id} "
            f"→ {snr_db} dB"
        )

    # =========================
    # SAVE METADATA
    # =========================

    metadata_path = (
        OUTPUT_DIR /
        f"metadata_{split_name}.csv"
    )

    df = pd.DataFrame(
        metadata
    )

    df.to_csv(
        metadata_path,
        index=False,
        encoding="utf-8"
    )

    # =========================
    # SUMMARY
    # =========================

    print()
    print("=" * 60)
    print("Finished!")
    print(
        f"Created: {len(metadata)} files"
    )
    print(
        f"Metadata: {metadata_path}"
    )
    print()
    print("Final SNR distribution:")

    for snr in SNR_LEVELS:

        count = sum(
            1
            for item in metadata
            if item["snr"] == snr
        )

        print(
            f"  {snr:>3} dB : "
            f"{count} files"
        )

    print("=" * 60)


# =========================
# MAIN for TRAIN
# =========================


# if __name__ == "__main__":

#     process_split(
#         "train-clean-100",
#         max_files=MAX_FILES
#     )



# =========================
# MAIN for DEV
# =========================

# if __name__ == "__main__":

#     process_split(
#         "dev-clean",
#         max_files=None
#     )

if __name__ == "__main__":

    process_split(
        "test-clean",
        max_files=None
    )