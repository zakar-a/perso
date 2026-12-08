@echo off
chcp 65001 >nul
title Mazagan Barber Shop - Mise a jour Base de Donnees Supabase
echo.
node "%~dp0scripts\migrate-loyalty-db.mjs"
echo.
pause
