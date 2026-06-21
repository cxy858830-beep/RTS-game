# RTS Prototype (简易原型)

## 依赖
- macOS 或 Linux
- SFML (graphics, window, system)

## 构建
```bash
cd "$(dirname "$0")"
clang++ -std=c++17 -Wall -Wextra -g src/main.cpp -o rts_game -lsfml-graphics -lsfml-window -lsfml-system
```

也可以直接运行：

```bash
bash ./build_and_run.sh
```

## 运行
```bash
./rts_game
```

## 字体
如果中文没有显示，把支持中文的字体放到 `assets/fonts/`，例如 `NotoSansSC-Regular.otf`。

## 玩法
- 左键框选单位，或点按进行单选
- 右键下达移动命令
- WASD 平移视角，鼠标滚轮缩放

## 当前内容
- 多阵营 RTS 原型
- 单位生产、建造、资源采集、AI
- 导弹车、防空车、轰炸机、母舰、无人机等单位
- 机枪塔、导弹井、激光塔、维修站、采矿机等建筑
