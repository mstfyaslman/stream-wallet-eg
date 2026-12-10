"""Verify the optional PayPal Agent Toolkit Python dependency is installed."""
import sys
from importlib.metadata import PackageNotFoundError, version

if sys.version_info < (3, 11):
    raise SystemExit("Python 3.11 or newer is required.")

try:
    installed = version("paypal-agent-toolkit")
except PackageNotFoundError:
    raise SystemExit("paypal-agent-toolkit is not installed. Run: pip install -r requirements.txt")

print(f"PayPal Agent Toolkit installed: {installed}")
print("This check does not authenticate with PayPal or create/capture payments.")
