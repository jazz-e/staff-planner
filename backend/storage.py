"""Database factory.

With MONGO_URL set, the app talks to a real MongoDB (original behaviour). Without it, it
runs on an in-memory Mongo-compatible store that is persisted to a JSON file, so the
desktop build needs no external database server.
"""
import asyncio
import logging
import os
from pathlib import Path

from bson import json_util

log = logging.getLogger(__name__)


class EmbeddedStore:
    def __init__(self, data_dir: Path):
        from mongomock_motor import AsyncMongoMockClient

        self.path = data_dir / "staff_planner.json"
        self.client = AsyncMongoMockClient()
        self.db = self.client["staff_planner"]
        self._lock = asyncio.Lock()
        data_dir.mkdir(parents=True, exist_ok=True)

    async def load(self) -> None:
        if not self.path.exists():
            return
        try:
            snapshot = json_util.loads(self.path.read_text(encoding="utf-8"))
        except Exception:
            log.exception("Could not read %s; starting with an empty database", self.path)
            self.path.replace(self.path.with_suffix(".corrupt.json"))
            return
        for name, docs in snapshot.items():
            if docs:
                await self.db[name].insert_many(docs)

    async def save(self) -> None:
        async with self._lock:
            snapshot = {}
            for name in await self.db.list_collection_names():
                snapshot[name] = await self.db[name].find({}).to_list(None)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json_util.dumps(snapshot), encoding="utf-8")
            os.replace(tmp, self.path)


def create_database():
    """Returns (client, db, embedded_store_or_None)."""
    mongo_url = os.environ.get("MONGO_URL")
    if mongo_url:
        from motor.motor_asyncio import AsyncIOMotorClient

        client = AsyncIOMotorClient(mongo_url)
        return client, client[os.environ["DB_NAME"]], None
    data_dir = Path(os.environ.get("STAFF_PLANNER_DATA_DIR") or Path(__file__).parent / "data")
    store = EmbeddedStore(data_dir)
    return store.client, store.db, store
