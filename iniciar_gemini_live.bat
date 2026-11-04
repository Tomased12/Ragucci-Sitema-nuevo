@echo off
title Gemini Live - Real-Time Voice Agent
cd /d "c:\Users\tomas\OneDrive\Escritorio\Calculadora RAGUCCI"
color 0B
cls
echo =======================================================
echo    Iniciando Gemini Live Voice Agent (FastAPI)
echo =======================================================
echo.
echo Servidor en: http://localhost:8000
echo WebSocket en: ws://localhost:8000/ws/audio
echo.
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
