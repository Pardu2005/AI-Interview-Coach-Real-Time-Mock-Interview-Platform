"""
AI Interview Coach - Configuration Template
Copy this file to 'config_local.py' (which is gitignored) and insert your private NVIDIA API key.
NEVER commit your real API key or 'config_local.py' to version control.
"""

# NVIDIA API Key: Used for resume question generation, answer evaluation, and final report
# Generate a new key at: https://build.nvidia.com/settings/api-keys
NVIDIA_API_KEY = "PASTE_YOUR_NVIDIA_KEY_HERE"

# NVIDIA hosted model (OpenAI-compatible NIM endpoint)
NVIDIA_MODEL = "nvidia/nemotron-3-ultra-550b-a55b"
