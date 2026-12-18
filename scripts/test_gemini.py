#!/usr/bin/env python3
"""Smoke-test the Gemini Developer API using GEMINI_API_KEY from the environment.

Install: python -m pip install --upgrade google-genai
Run:
  export GEMINI_API_KEY="your_key"
  python scripts/test_gemini.py
Optional model override:
  GEMINI_MODEL="gemini-3.8-flash" python scripts/test_gemini.py
"""
import os
import sys

def main() -> int:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("ERROR: GEMINI_API_KEY is not set. Set it in your shell; do not paste it into this file.")
        return 2

    try:
        from google import genai
    except ImportError:
        print("ERROR: google-genai is not installed. Run: python -m pip install --upgrade google-genai")
        return 2

    model = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
    try:
        with genai.Client(api_key=api_key) as client:
            response = client.models.generate_content(
                model=model,
                contents="اكتب: نجح اتصال Gemini مع Stream Wallet. ثم اشرح ذلك في جملة عربية قصيرة.",
            )
        answer = (response.text or "").strip()
        if not answer:
            print("ERROR: Gemini returned no text. Check model access and API response.")
            return 1
        print("SUCCESS: Gemini API connection is working.")
        print(f"Model: {model}")
        print("Response:")
        print(answer)
        return 0
    except Exception as exc:
        # Avoid printing request headers or the API key.
        print(f"ERROR: Gemini test failed ({type(exc).__name__}): {exc}")
        return 1

if __name__ == "__main__":
    sys.exit(main())
