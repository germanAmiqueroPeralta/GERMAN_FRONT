"""Borra y vuelve a crear la base de datos de las pruebas E2E, con migraciones y datos de prueba.

Se ejecuta desde srs-back (usa su .env para el host y las credenciales). Por seguridad solo toca
bases cuyo nombre termina en "_e2e".
"""

import asyncio
import os
import subprocess
import sys

import asyncpg
from dotenv import load_dotenv


async def recreate(name: str) -> None:
    user = os.getenv("DB_ADMIN_USER") or os.getenv("DB_USER", "postgres")
    password = os.getenv("DB_ADMIN_PASSWORD") or os.getenv("DB_PASSWORD")
    conn = await asyncpg.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "5432")),
        user=user,
        password=password,
        database="postgres",
        ssl=os.getenv("DB_SSLMODE", "prefer"),
    )
    try:
        await conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await conn.execute(f'CREATE DATABASE "{name}"')
    finally:
        await conn.close()


def main() -> None:
    load_dotenv(os.path.join(os.getcwd(), ".env"))
    name = os.getenv("DB_NAME", "")
    if not name.endswith("_e2e") or not name.replace("_", "").isalnum():
        sys.exit(f"DB_NAME debe terminar en _e2e (recibido: {name!r})")
    asyncio.run(recreate(name))
    env = {**os.environ, "PYTHONUTF8": "1"}
    for module in ("scripts.migrate", "scripts.seed"):
        subprocess.run([sys.executable, "-m", module], check=True, env=env)


if __name__ == "__main__":
    main()
