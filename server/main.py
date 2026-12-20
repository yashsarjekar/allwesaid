"""What the hosting company runs: uvicorn server.main:app"""
from .app import make_app

app = make_app()
