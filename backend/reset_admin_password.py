"""Reset an administrator password with direct access to the application database."""
import argparse
import asyncio
import getpass
import os


async def reset():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", help="Desktop app data directory (uses embedded storage)")
    args = parser.parse_args()
    if args.data_dir:
        os.environ["MONGO_URL"] = ""
        os.environ["STAFF_PLANNER_DATA_DIR"] = args.data_dir

    import server

    if server.embedded_store:
        await server.embedded_store.load()
    try:
        admins = await server.db.people.find(
            {"role": "admin", "active": True}, {"_id": 0, "id": 1, "name": 1}
        ).to_list(1000)
        if not admins:
            raise SystemExit("No active administrator found.")
        for admin in admins:
            print(f"{admin['id']}  {admin['name']}")
        person_id = input("Administrator ID: ").strip()
        if not any(admin["id"] == person_id for admin in admins):
            raise SystemExit("Administrator ID not found.")
        password = getpass.getpass("New password (at least 12 characters): ")
        if len(password) < 12 or len(password) > 1024:
            raise SystemExit("Password must contain 12 to 1024 characters.")
        if password != getpass.getpass("Confirm password: "):
            raise SystemExit("Passwords do not match.")
        password_hash = await asyncio.to_thread(server.hash_password, password)
        if not await server.db.auth_credentials.find_one({"_id": "bootstrap"}):
            await server.db.auth_credentials.insert_one({
                "_id": "bootstrap", "person_id": person_id, "password_hash": password_hash,
            })
        else:
            await server.db.auth_credentials.update_one(
                {"person_id": person_id},
                {"$set": {"password_hash": password_hash}, "$setOnInsert": {"_id": person_id}},
                upsert=True,
            )
        await server.db.auth_sessions.delete_many({"person_id": person_id})
        if server.embedded_store:
            await server.embedded_store.save()
        print("Administrator password reset.")
    finally:
        server.client.close()


if __name__ == "__main__":
    asyncio.run(reset())
