# test-superagent

一个用于测试的简单仓库。

## 贪吃蛇游戏

用浏览器打开 [`snake/index.html`](snake/index.html) 即可游玩，无需安装或构建。

- 方向键 / WASD：移动
- 空格：暂停 / 继续
- R：重新开始

运行逻辑测试：

```bash
node --test snake/snake.test.mjs
```

## 俄罗斯方块

用浏览器打开 [`tetris/index.html`](tetris/index.html) 即可游玩，无需安装或构建。

- ← → / A D：左右移动
- ↑ / W / X：顺时针旋转，Z：逆时针旋转
- ↓ / S：加速下落
- 空格：直接落下
- P / Esc：暂停 / 继续
- Enter：开始 / 继续 / 重新开始
- R：重新开始

运行逻辑测试：

```bash
node --test tetris/tetris.test.mjs
```
