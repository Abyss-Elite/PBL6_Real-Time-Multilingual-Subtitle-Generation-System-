import numpy as np
import soundfile as sf

# =========================
# 1. Đường dẫn file
# =========================

clean_path = "data/librispeech/train-clean-100/19/198/19-198-0000.flac"

noise_path = "data/musan/noise/free-sound/noise-free-sound-0000.wav"  # sẽ thay bằng file noise thật

output_path = "data/noisy/test_noisy_10db.wav"

# =========================
# 2. Đọc audio
# =========================

clean, clean_sr = sf.read(clean_path)
noise, noise_sr = sf.read(noise_path)

print("Clean sample rate:", clean_sr)
print("Noise sample rate:", noise_sr)

# =========================
# 3. Kiểm tra sample rate
# =========================

if clean_sr != noise_sr:
    raise ValueError("Sample rate của clean và noise không giống nhau!")

# =========================
# 4. Đảm bảo noise đủ dài
# =========================

if len(noise) < len(clean):
    repeat = int(np.ceil(len(clean) / len(noise)))
    noise = np.tile(noise, repeat)

noise = noise[:len(clean)]

# =========================
# 5. Chuẩn hóa theo SNR
# =========================

snr_db = 10

clean_power = np.mean(clean ** 2)
noise_power = np.mean(noise ** 2)

desired_noise_power = clean_power / (10 ** (snr_db / 10))

noise = noise * np.sqrt(desired_noise_power / noise_power)

# =========================
# 6. Trộn clean + noise
# =========================

noisy = clean + noise

# =========================
# 7. Tránh clipping
# =========================

max_value = np.max(np.abs(noisy))

if max_value > 1:
    noisy = noisy / max_value

# =========================
# 8. Lưu file
# =========================

sf.write(output_path, noisy, clean_sr)

print("Created:", output_path)