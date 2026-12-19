"""Opt an existing running Kaggle or RunPod session into its own website lease."""
import argparse
import json
import os
from pathlib import Path
import socket

from named_runtime_registration import heartbeat, register


def alive(record):
    try:
        fields = ["api_pid"]
        if record.get("tunnel_pid"):
            fields.append("tunnel_pid")
        if record.get("gpu_pid"):
            fields.append("gpu_pid")
        for field in fields:
            os.kill(int(record[field]), 0)
        for port in (8765, 8800):
            with socket.socket() as connection:
                connection.settimeout(2)
                if connection.connect_ex(("127.0.0.1", port)):
                    return False
        return True
    except (OSError, KeyError, TypeError, ValueError):
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--provider", choices=("kaggle", "runpod"), required=True)
    parser.add_argument("--record", type=Path, required=True)
    parser.add_argument("--website", default="https://beautycore-demo.onrender.com")
    args = parser.parse_args()
    record = json.loads(args.record.read_text(encoding="utf-8"))
    declared = record.get("provider")
    if declared is not None and declared != args.provider:
        raise SystemExit("The runtime record belongs to a different provider.")
    if not alive(record):
        raise SystemExit("Start the existing provider first. No process was launched or changed.")
    key = os.getenv("AI_BACKEND_API_KEY", "")
    if not key and args.provider == "kaggle":
        from kaggle_secrets import UserSecretsClient
        key = UserSecretsClient().get_secret("AI_BACKEND_API_KEY")
    if len(key) < 32:
        raise SystemExit("The existing backend credential is unavailable.")
    named = {**record, "provider": args.provider}
    acknowledgement = register(args.website, named, key)
    named["registration_expires_at"] = acknowledgement["expires_at"]
    print("Named provider connected:", args.provider, flush=True)
    # This process owns only the additional named lease. The original heartbeat
    # and every existing model, server, tunnel and session record remain intact.
    heartbeat(args.website, named, key, alive=alive)


if __name__ == "__main__":
    main()
