"""Gives every test its own empty PostgreSQL database.

The tests start a temporary PostgreSQL of their own on a free port and delete it at the end.
They never use DATABASE_URL or a PostgreSQL that is already running. Needs `initdb` and `pg_ctl` (brew install postgresql)."""
import itertools
import shutil
import socket
import subprocess
import tempfile
from pathlib import Path

import psycopg
import pytest

number = itertools.count(1)


@pytest.fixture(scope="session")
def postgres():
    initdb, pg_ctl = shutil.which("initdb"), shutil.which("pg_ctl")
    if not (initdb and pg_ctl):
        pytest.exit("The tests need PostgreSQL's own programs (initdb and pg_ctl) on this computer: brew install postgresql", 1)
    folder = Path(tempfile.mkdtemp(prefix="allwesaid-test-"))
    with socket.socket() as x:
        x.bind(("127.0.0.1", 0))
        port = x.getsockname()[1]
    try:
        subprocess.run([initdb, "-D", folder / "db", "-U", "test", "-A", "trust", "-E", "UTF8", "--locale=C", "-N"], check=True, capture_output=True)
        subprocess.run([pg_ctl, "-D", folder / "db", "-l", folder / "log", "-w", "start", "-o",
                        f"-p {port} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off"], check=True, stdout=subprocess.DEVNULL)
        yield f"postgresql://test@127.0.0.1:{port}"
    finally:
        subprocess.run([pg_ctl, "-D", folder / "db", "-m", "immediate", "-w", "stop"], capture_output=True)
        shutil.rmtree(folder, ignore_errors=True)


@pytest.fixture(autouse=True)
def database(postgres, monkeypatch):
    name = f"t{next(number)}"
    with psycopg.connect(f"{postgres}/postgres", autocommit=True) as db:
        db.execute(f"CREATE DATABASE {name}")
    monkeypatch.setenv("DATABASE_URL", f"{postgres}/{name}")
    return f"{postgres}/{name}"
