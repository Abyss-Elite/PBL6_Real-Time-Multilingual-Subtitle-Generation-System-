import sounddevice as sd
import numpy as np
import wave

DEVICE = 1
SAMPLE_RATE = 16000
CHANNELS = 1
DURATION = 10
OUTPUT_FILE = "test_microphone.wav"

print("=" * 60)
print("MICROPHONE TEST")
print("=" * 60)

print(f"Device      : {DEVICE}")
print(f"Sample rate : {SAMPLE_RATE} Hz")
print(f"Channels    : {CHANNELS}")
print(f"Duration    : {DURATION} seconds")
print()
print("Hãy nói vào microphone trong 10 giây...")
print("Bắt đầu!")

audio = sd.rec(
    int(DURATION * SAMPLE_RATE),
    samplerate=SAMPLE_RATE,
    channels=CHANNELS,
    dtype="int16",
    device=DEVICE
)

sd.wait()

print("Đã thu xong!")

with wave.open(OUTPUT_FILE, "wb") as wf:
    wf.setnchannels(CHANNELS)
    wf.setsampwidth(2)
    wf.setframerate(SAMPLE_RATE)
    wf.writeframes(audio.tobytes())

print(f"File đã lưu: {OUTPUT_FILE}")

# Kiểm tra mức âm thanh
audio_float = audio.astype(np.float32)

print()
print("AUDIO CHECK")
print("-" * 60)
print(f"Max amplitude : {np.max(np.abs(audio_float)):.0f}")
print(f"RMS           : {np.sqrt(np.mean(audio_float ** 2)):.0f}")

if np.max(np.abs(audio_float)) < 100:
    print("WARNING: Âm thanh rất nhỏ hoặc microphone chưa thu được tiếng.")
else:
    print("OK: Microphone đang thu được âm thanh.")