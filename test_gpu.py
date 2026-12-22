
import torch

print("GPU:", torch.cuda.get_device_name(0))
print("Compute Capability:", torch.cuda.get_device_capability(0))

# Kiểm tra FP16
device = torch.device("cuda")
a = torch.randn(1024, 1024, device=device, dtype=torch.float16)
b = torch.randn(1024, 1024, device=device, dtype=torch.float16)

c = torch.matmul(a, b)
torch.cuda.synchronize()

print("FP16 test:", c.shape)
print("FP16 dtype:", c.dtype)
print("CUDA available:", torch.cuda.is_available())

# Kiểm tra bộ nhớ
print("Allocated:", round(torch.cuda.memory_allocated() / 1024**3, 3), "GB")
print("Reserved:", round(torch.cuda.memory_reserved() / 1024**3, 3), "GB")
print("Total VRAM:", round(torch.cuda.get_device_properties(0).total_memory / 1024**3, 3), "GB")

del a, b, c
torch.cuda.empty_cache()

print("GPU test completed!")
