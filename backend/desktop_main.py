"""Entry point for the bundled desktop backend (run by the Tauri shell as a sidecar)."""
import argparse
import os
import sys
import threading


def watch_stdin_for_parent_exit() -> None:
    # The Tauri shell keeps our stdin pipe open; EOF means the app is gone.
    def watch():
        try:
            while sys.stdin.buffer.read(1024):
                pass
        except Exception:
            pass
        os._exit(0)

    threading.Thread(target=watch, daemon=True).start()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", default=None)
    parser.add_argument("--exit-on-stdin-close", action="store_true")
    args = parser.parse_args()

    # Always use the embedded database, even if a developer .env defines MONGO_URL.
    os.environ["MONGO_URL"] = ""
    if args.data_dir:
        os.environ["STAFF_PLANNER_DATA_DIR"] = args.data_dir
    if args.exit_on_stdin_close:
        watch_stdin_for_parent_exit()

    import uvicorn

    import server

    uvicorn.run(server.app, host=args.host, port=args.port, log_level="info", log_config=None)


if __name__ == "__main__":
    main()
