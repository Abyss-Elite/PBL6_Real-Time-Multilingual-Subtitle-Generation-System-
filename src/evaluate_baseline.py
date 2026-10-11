from pathlib import Path
import time

import pandas as pd
import whisper
from jiwer import wer, cer


# =========================
# CONFIG
# =========================

PROJECT_ROOT = Path(__file__).resolve().parent.parent

METADATA_PATH = (
    PROJECT_ROOT
    / "data"
    / "noisy"
    / "metadata_test-clean.csv"
)

RESULT_PATH = (
    PROJECT_ROOT
    / "data"
    / "noisy"
    / "baseline_results.csv"
)

MODEL_NAME = "small"


# =========================
# LOAD DATASET
# =========================

print("=" * 60)
print("Loading test dataset...")
print("=" * 60)

df = pd.read_csv(METADATA_PATH)

print(f"Test samples: {len(df)}")
print()


# =========================
# LOAD WHISPER
# =========================

print("Loading Whisper model...")

model = whisper.load_model(MODEL_NAME)

print("Model loaded!")
print()


# =========================
# TRANSCRIBE
# =========================

results = []

start_time = time.time()

for index, row in df.iterrows():

    audio_path = PROJECT_ROOT / row["audio"]

    reference = str(row["text"])
    snr = int(row["snr"])

    # -------------------------
    # Whisper inference
    # -------------------------

    result = model.transcribe(
        str(audio_path),
        language="en",
        fp16=False
    )

    prediction = result["text"].strip()

    # -------------------------
    # Save result
    # -------------------------

    results.append(
        {
            "audio": row["audio"],
            "snr": snr,
            "reference": reference,
            "prediction": prediction,
        }
    )

    # -------------------------
    # Progress
    # -------------------------

    current = index + 1

    if current % 10 == 0 or current == len(df):

        elapsed = time.time() - start_time

        avg_time = elapsed / current

        remaining = (
            avg_time *
            (len(df) - current)
        )

        print(
            f"[{current}/{len(df)}] "
            f"Elapsed: {elapsed / 60:.1f} min | "
            f"ETA: {remaining / 60:.1f} min"
        )


# =========================
# SAVE PREDICTIONS
# =========================

results_df = pd.DataFrame(results)

results_df.to_csv(
    RESULT_PATH,
    index=False,
    encoding="utf-8"
)

print()
print("=" * 60)
print("Inference finished!")
print(f"Results saved to:")
print(RESULT_PATH)
print("=" * 60)


# =========================
# OVERALL WER / CER
# =========================

overall_reference = (
    results_df["reference"]
    .astype(str)
    .tolist()
)

overall_prediction = (
    results_df["prediction"]
    .astype(str)
    .tolist()
)

overall_wer = wer(
    overall_reference,
    overall_prediction
)

overall_cer = cer(
    overall_reference,
    overall_prediction
)

print()
print("=" * 60)
print("OVERALL RESULTS")
print("=" * 60)

print(
    f"WER: {overall_wer * 100:.2f}%"
)

print(
    f"CER: {overall_cer * 100:.2f}%"
)


# =========================
# RESULTS BY SNR
# =========================

print()
print("=" * 60)
print("RESULTS BY SNR")
print("=" * 60)

summary = []

for snr in sorted(
    results_df["snr"].unique(),
    reverse=True
):

    subset = results_df[
        results_df["snr"] == snr
    ]

    references = (
        subset["reference"]
        .astype(str)
        .tolist()
    )

    predictions = (
        subset["prediction"]
        .astype(str)
        .tolist()
    )

    snr_wer = wer(
        references,
        predictions
    )

    snr_cer = cer(
        references,
        predictions
    )

    summary.append(
        {
            "snr": snr,
            "samples": len(subset),
            "wer": snr_wer,
            "cer": snr_cer,
        }
    )

    print(
        f"SNR {snr:>3} dB | "
        f"Samples: {len(subset):>4} | "
        f"WER: {snr_wer * 100:>6.2f}% | "
        f"CER: {snr_cer * 100:>6.2f}%"
    )


# =========================
# SAVE SUMMARY
# =========================

summary_df = pd.DataFrame(summary)

summary_path = (
    PROJECT_ROOT
    / "data"
    / "noisy"
    / "baseline_summary.csv"
)

summary_df.to_csv(
    summary_path,
    index=False
)

print()
print("=" * 60)
print("Baseline evaluation complete!")
print(f"Summary saved to:")
print(summary_path)
print("=" * 60)