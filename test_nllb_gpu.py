
import os
import time
import torch
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM


# ============================================================
# 1. CONFIGURATION
# ============================================================

MODEL_PATH = "./models/checkpoint-7500"

DTYPE = torch.float16

MAX_INPUT_LENGTH = 128
MAX_NEW_TOKENS = 64

NUM_BENCHMARK_RUNS = 6

LANGUAGES = {
    "English": "eng_Latn",
    "Japanese": "jpn_Jpan"
}

TEST_TEXT = "Hôm nay thời tiết ở Đà Nẵng rất đẹp."

GB = 1024 ** 3


# ============================================================
# 2. CHECK GPU
# ============================================================

print("=" * 65)
print("NLLB-600M GPU INFERENCE TEST")
print("=" * 65)

if not torch.cuda.is_available():
    raise RuntimeError("CUDA is not available!")

torch.cuda.empty_cache()
torch.cuda.reset_peak_memory_stats()

GPU_NAME = torch.cuda.get_device_name(0)

TOTAL_VRAM = (
    torch.cuda.get_device_properties(0).total_memory / GB
)

print(f"GPU: {GPU_NAME}")
print(f"VRAM: {TOTAL_VRAM:.2f} GB")
print(f"PyTorch: {torch.__version__}")
print(f"CUDA: {torch.version.cuda}")
print(f"Model path: {MODEL_PATH}")


# ============================================================
# 3. LOAD TOKENIZER
# ============================================================

print("\n[1] Loading tokenizer...")

tokenizer = AutoTokenizer.from_pretrained(
    MODEL_PATH,
    local_files_only=True,
    src_lang="vie_Latn"
)

print("Tokenizer loaded successfully!")


# ============================================================
# 4. LOAD MODEL WITH CPU/GPU OFFLOADING
# ============================================================

print("\n[2] Loading model with CPU/GPU offloading...")

torch.cuda.empty_cache()

model = AutoModelForSeq2SeqLM.from_pretrained(
    MODEL_PATH,
    torch_dtype=DTYPE,
    device_map="auto",
    max_memory={
        0: "2.5GiB",
        "cpu": "12GiB"
    },
    low_cpu_mem_usage=True,
    local_files_only=True
)

model.eval()

print("Model loaded successfully!")


# ============================================================
# 5. DEVICE DIAGNOSTICS
# ============================================================

print("\n" + "=" * 65)
print("[DEVICE DIAGNOSTICS]")
print("=" * 65)

device_map = getattr(model, "hf_device_map", None)

print("\nModel device map:")

if device_map is not None:
    for module, device in device_map.items():
        print(f"  {module}: {device}")
else:
    print("  Device map attribute not available.")

print("\nModel information:")

print("Model class:", model.__class__.__name__)
print("Model type:", model.config.model_type)

print(
    "Input embedding device:",
    model.get_input_embeddings().weight.device
)


# Count parameters by device

print("\nParameter distribution:")

device_counts = {}

for name, param in model.named_parameters():

    device = str(param.device)

    if device not in device_counts:
        device_counts[device] = {
            "count": 0,
            "memory": 0
        }

    device_counts[device]["count"] += param.numel()

    device_counts[device]["memory"] += (
        param.numel() * param.element_size()
    )

for device, info in device_counts.items():

    memory_gb = info["memory"] / GB

    print(f"\nDevice: {device}")
    print(f"Parameters: {info['count']:,}")
    print(f"Memory: {memory_gb:.3f} GB")


# ============================================================
# 6. GPU MEMORY INFORMATION
# ============================================================

def show_memory():

    allocated = torch.cuda.memory_allocated() / GB
    reserved = torch.cuda.memory_reserved() / GB
    peak = torch.cuda.max_memory_allocated() / GB

    print(f"Allocated VRAM: {allocated:.3f} GB")
    print(f"Reserved VRAM:  {reserved:.3f} GB")
    print(f"Peak VRAM:      {peak:.3f} GB")


print("\n[3] GPU memory after loading:")
show_memory()


# ============================================================
# 7. TRANSLATION FUNCTION
# ============================================================

def translate(text, target_lang):

    tokenizer.src_lang = "vie_Latn"

    inputs = tokenizer(
        text,
        return_tensors="pt",
        truncation=True,
        max_length=MAX_INPUT_LENGTH
    )

    # Place input on the input embedding device.
    input_device = model.get_input_embeddings().weight.device

    inputs = {
        key: value.to(input_device)
        for key, value in inputs.items()
    }

    # Get target language token ID.
    target_id = tokenizer.convert_tokens_to_ids(target_lang)

    if target_id == tokenizer.unk_token_id:
        raise ValueError(
            f"Invalid target language: {target_lang}"
        )

    # Measure inference latency.
    if torch.cuda.is_available():
        torch.cuda.synchronize()

    start = time.perf_counter()

    with torch.inference_mode():

        outputs = model.generate(
            **inputs,
            forced_bos_token_id=target_id,
            max_new_tokens=MAX_NEW_TOKENS,
            num_beams=1,
            do_sample=False
        )

    if torch.cuda.is_available():
        torch.cuda.synchronize()

    latency = (time.perf_counter() - start) * 1000

    result = tokenizer.batch_decode(
        outputs,
        skip_special_tokens=True
    )[0]

    return result, latency


# ============================================================
# 8. BENCHMARK FUNCTION
# ============================================================

def benchmark_translation(
    text,
    target_lang,
    language_name,
    runs=NUM_BENCHMARK_RUNS
):

    print("\n" + "=" * 65)
    print(f"BENCHMARK: Vietnamese -> {language_name}")
    print("=" * 65)

    latencies = []
    result = None

    for i in range(runs):

        result, latency = translate(
            text,
            target_lang
        )

        if i == 0:

            print(
                f"Run {i + 1} (Warm-up): "
                f"{latency:.2f} ms"
            )

        else:

            latencies.append(latency)

            print(
                f"Run {i + 1}: "
                f"{latency:.2f} ms"
            )

    average_latency = sum(latencies) / len(latencies)

    min_latency = min(latencies)
    max_latency = max(latencies)

    print("\nBenchmark results:")

    print(f"Average latency: {average_latency:.2f} ms")
    print(f"Minimum latency: {min_latency:.2f} ms")
    print(f"Maximum latency: {max_latency:.2f} ms")

    print("\nTranslation output:")
    print("Input:", text)
    print("Output:", result)

    return {
        "language": language_name,
        "result": result,
        "warmup": None,
        "average": average_latency,
        "minimum": min_latency,
        "maximum": max_latency
    }


# ============================================================
# 9. VIETNAMESE -> ENGLISH
# ============================================================

print("\n[4] Vietnamese -> English")

try:

    result_en = benchmark_translation(
        TEST_TEXT,
        LANGUAGES["English"],
        "English"
    )

except Exception as e:

    print("\nEnglish translation error:")
    print(repr(e))

    raise


# ============================================================
# 10. VIETNAMESE -> JAPANESE
# ============================================================

print("\n[5] Vietnamese -> Japanese")

try:

    result_ja = benchmark_translation(
        TEST_TEXT,
        LANGUAGES["Japanese"],
        "Japanese"
    )

except Exception as e:

    print("\nJapanese translation error:")
    print(repr(e))

    raise


# ============================================================
# 11. FINAL GPU MEMORY
# ============================================================

print("\n" + "=" * 65)
print("[6] FINAL GPU MEMORY")
print("=" * 65)

show_memory()


# ============================================================
# 12. BENCHMARK SUMMARY
# ============================================================

print("\n" + "=" * 65)
print("[7] BENCHMARK SUMMARY")
print("=" * 65)

print(
    f"Vietnamese -> English: "
    f"{result_en['average']:.2f} ms"
)

print(
    f"Vietnamese -> Japanese: "
    f"{result_ja['average']:.2f} ms"
)


# ============================================================
# 13. COMPLETED
# ============================================================

print("\n" + "=" * 65)
print("NLLB GPU TEST COMPLETED")
print("=" * 65)
 