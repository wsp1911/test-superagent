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

## 俄罗斯方块游戏

用浏览器打开 [`tetris/index.html`](tetris/index.html) 即可游玩，无需安装或构建。

- 方向键 / WASD：← → 移动，↑ 旋转，↓ 加速下落
- X：旋转
- P：暂停 / 继续
- R：重新开始

运行逻辑测试：

```bash
node --test tetris/tetris.test.mjs
```
