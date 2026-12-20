# 🎄 Merry Christmas! — 原生 WebGL 粒子圣诞树互动网页

> 用**单个不到 1 MB 的零框架 HTML 文件**，打造极光夜空下会呼吸的 3D 粒子圣诞树：支持 **21 点隔空手势操控**、**本地上传合照嵌入金色相框**、**7 套主题平滑切换**、**26×18 柔性 3D 蝴蝶**、**21,700 粒子 19 骨骼雪地双人华尔兹**与**六角冰晶落雪**。

- 🌐 **在线体验地址（GitHub Pages）**：https://ecoai-xing.github.io/ai-christmas-tree/
- 📝 **完整网页生成提示词**：[PROMPTS.md](./PROMPTS.md)
- 🎨 **AI 视觉设计参考图**：[design-sheets/](./design-sheets)
- ✨ **作者**：`@Ai咖啡因`（GitHub: [@ecoai-xing](https://github.com/ecoai-xing)）

---

## ✨ 核心亮点与交互功能

### 右上角核心交互
- 🎵 **背景音乐开关**：内置示例配乐 `bgm.mp3`（3/4 拍 72.5 BPM 八音盒圆舞曲），通过 `Web Audio API (AnalyserNode)` 实时提取低频节拍驱动树顶宝石星脉动（也可随时替换为你自己的 `.mp3`）。
- 🖼 **专属合照上传**：支持一键选择多张本地照片，自动嵌进发光金色相框绕树旋转；树身散开为金色星海时，点击或捏合照片即可拉到眼前放大。
- 🗑 **一键清空照片**：已挂载照片时自动出现，点击后平滑淡出移除。
- 🔗 **端到端加密短链分享**：点击分享按钮可自定义底部祝福语，将合照（最多 8 张）+ 当前树色 + 蝴蝶/落雪/华尔兹开关在**本地浏览器 AES-128-GCM 加密**后生成专属短链（`#s=<id>.<key>`），发到微信点开即看；密钥仅保存在链接 `#` 片段中，服务端无法查看内容，**30 天后自动销毁**。
- 💾 **本地草稿防丢失**：未分享前刷新浏览器也会通过 `IndexedDB` 自动保留当前照片与设置。
- ✋ **21 点隔空手势魔法**（基于浏览器端 MediaPipe `HandLandmarker`）：
  - **四指/五指张开**：整棵圣诞树瞬间绽放为漫天金色星海
  - **五指握拳**：满天星光重新聚拢回冷杉圣诞树
  - **拇指与食指捏合**：自动锁定视野中心最近的照片拉到眼前
  - **掌心左右挥动**：隔空 360° 丝滑旋转圣诞树视角

### 左上角氛围特效与外观定制
- 🦋 **炫彩荧光蝴蝶**：`26×18` 可弯曲 3D 双翼网格，按 `2.7 Hz` 扑翼 + 滑翔节律绕树起舞，尾部洒出彩色光斑与白雾。
- ❄️ **冰晶落雪**：六角冰晶雪花与远近细雪点双层景深渲染。
- 🎄 **7 种树色主题切换**：深绿冷杉 / 玫瑰粉 / 薰衣草紫 / 冰雪白 / 香槟金 / 冰川蓝 / 流动七彩，平滑过渡。
- 💃 **雪地双人华尔兹彩蛋**：`21,700` 颗粒子雕刻出男女舞者，绑定 `19` 根骨骼与独立飘动布料裙摆层，按 `72.5 BPM` 节奏循环演绎 7 套华尔兹舞步。

---

## 🛠 技术栈拆解（零框架单文件 `< 1 MB`）

| 模块 | 实现方案与关键技术 |
| :--- | :--- |
| **前端架构** | **零框架纯单文件 HTML**（`index.html` ≈ 755 KB），无构建工具、开箱即用 |
| **3D 渲染引擎** | **原生 WebGL + 自定义 GLSL Shader**，实时渲染约 **64,000+ 颗粒子**（冷杉针叶、螺旋灯带、6 圈冰蓝地环、雪床、fbm 极光夜空、脉动粉钻星） |
| **2D → 3D 雕塑** | 读取男女舞者正/侧/背三视图轮廓与纹理采样，程序化重建三维粒子外壳并挂载 **19 根骨骼 + IK 腿部解算 + 布料层拖尾** |
| **3D 柔性蝴蝶** | `26×18` 翼面细分网格，非对称上扬/下扑插值与后翅相位滞后 |
| **视觉手势识别** | **`@mediapipe/tasks-vision` (HandLandmarker GPU Delegate)**，浏览器端实时追踪 21 个手部关键点 |
| **音频时钟同步** | **Web Audio API (`AnalyserNode`)** 实时低频能量检测 + `audio.currentTime` 强拍对齐（`72.5 BPM` / 3-4 拍） |
| **前景雪花与光晕** | **HTML5 Canvas 2D** 叠加复合混合模式（`lighter`） |

---

## 🚀 本地运行与部署指南

> ⚠️ **注意**：浏览器出于安全策略，直接双击 `file://` 打开可能会限制摄像头手势权限及 Web Audio 节拍分析，**推荐通过本地静态服务器或 HTTPS 访问**。

### 1. 本地一键运行
```bash
git clone https://github.com/ecoai-xing/ai-christmas-tree.git
cd ai-christmas-tree

# 启动本地静态服务器（任选其一）
python3 -m http.server 8080
# 或 npx serve .
```
随后在 Chrome / Edge 浏览器打开：`http://localhost:8080`

### 2. 开启「端到端加密短链分享」（Cloudflare Workers + KV · 免绑卡 · 30 天自动销毁）

仓库内置了完整的 Cloudflare Workers + KV 零知识加密后端（见 [`worker/`](./worker)），免费额度即可直接使用（无需绑卡、原生 `expirationTtl` 30 天自动销毁）：

```bash
cd worker

# 1. 登录 Cloudflare（首次）
npx wrangler login

# 2. 部署 Worker（Wrangler v4 会自动创建并绑定 KV 命名空间）
npm run deploy
```

部署完成后有两种上线方式：
- **方式一（GitHub Pages 前端 + Worker API）**：在 `index.html` 中搜索 `const SHARE_API = ''`，填入部署得到的 Worker 地址（末尾不带 `/`），提交推送到 GitHub 即可。
- **方式二（一体化托管，如后续绑了自有域名强烈推荐）**：取消 `worker/wrangler.toml` 底部 `[assets]` 的注释，重新执行 `npm run deploy`，并在 Cloudflare Dashboard 绑定自有域名，前端与 `/api/share` 同域直连、国内微信打开最稳。

> 🧪 **免账号本地体验**：无需 Cloudflare 账号，直接在仓库根目录运行 `node worker/local-dev-server.mjs`，浏览器打开 `http://127.0.0.1:8787` 即可本地实测完整的加密上传、短链生成与解密还原流程。

### 3. 纯静态一键部署（仅体验本地上传）
- **GitHub Pages**：Fork 本仓库 → 进入 `Settings` → `Pages` → `Source` 选择 `main` 分支根目录，保存即可获得 `https://<你的用户名>.github.io/ai-christmas-tree/` 链接。
- **Vercel / Netlify**：直接导入仓库或运行 `npx vercel --prod` 即可 10 秒生成 HTTPS 链接。

---

## 📂 仓库文件说明

```text
ai-christmas-tree/
├── index.html       # 核心单文件互动网页源码（含 E2EE 端到端加密短链分享与本地草稿保存）
├── bgm.mp3          # 体验示例配乐（72.5 BPM 三四拍八音盒圆舞曲，支持替换为自选音乐）
├── worker/          # Cloudflare Workers + KV 加密短链后端（免绑卡 · 30 天原生自动销毁 + 本地联调服务）
├── PROMPTS.md       # 从零用 AI 生成此页面的完整结构化提示词与参数速查表
├── design-sheets/   # 圣诞树油画风格、蝴蝶设计图、男女舞者三视图等视觉参考图
├── README.md        # 项目技术文档与使用说明
└── LICENSE          # MIT 开源协议
```

如果你喜欢这个项目或成功用它做出了一棵专属圣诞树，欢迎点个 **Star ⭐** 支持！
