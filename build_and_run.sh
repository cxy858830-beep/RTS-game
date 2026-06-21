#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
clang++ -std=c++17 -Wall -Wextra -g src/main.cpp -o rts_game -lsfml-graphics -lsfml-window -lsfml-system
./rts_game
