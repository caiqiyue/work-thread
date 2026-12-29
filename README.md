# <img src="docs/assets/icon.png" width="44" alt=""> cldex

**简体中文** · [English](README.en.md)

## 切换项目，接着上次的思路写。

cldex 是一款适用于 **macOS 和 Windows** 的 AI 编程工作台。把本地项目和 SSH 远程项目放在一起管理，在会话旁边打开终端、预览文件、检查 Git 改动。

[产品页与交互演示](site/index.html) · [快速开始](#快速开始) · [平台差异](#平台差异) · [使用文档](docs/index.md) · [反馈问题](https://github.com/caiqiyue/work-thread/issues)

[![cldex 工作台交互示例，展示本地项目和 SSH 项目中的会话](docs/assets/workspace-zh-CN.png)](site/index.html)

_上图为产品页的交互示例，使用虚构数据。当前版本从源码运行，暂未发布安装包。_

## 从一个具体问题开始

假设你正在修购物车角标，后端同事请你看一个分页问题。

1. **打开本地项目。** 选择 Codex，指定前端目录，让它检查同款商品的数量统计。打开 Git Diff，确认修改范围。
2. **切到服务器。** 用 SSH 连接后端项目，在远程目录中启动 Claude Code。用终端跑分页测试，核对结果。
3. **回来继续。** 在原项目中查看 Codex 历史，选择需要的会话，在新标签页里恢复。浏览历史不会自动接管其他进程中的活跃会话。

还可以用 Git 工作树隔离并行修改，在设置中启用飞书扩展，或用 Web Desktop 访问工作台。详见[仓库协作指南](docs/repository.md)和[代理支持列表](PROVIDER-SUPPORT.md)。

## 快速开始

准备 Git、Node.js 22 或更高版本（推荐仓库指定的 24）、npm、Python 3，以及至少一个已安装并登录的代理 CLI。先按下表准备原生编译工具，再在终端或 PowerShell 中运行以下命令。

```sh
git clone https://github.com/caiqiyue/work-thread.git
cd work-thread
npm ci
npm run dev
```

首次安装会下载 Electron 并编译原生依赖，需要能访问 npm 和 Electron 下载源。再次启动时，在仓库目录运行 `npm run dev` 即可。开发模式使用独立的数据目录。

## 平台差异

| 项目             | macOS                                             | Windows                                                                                               |
| ---------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 编译工具         | 运行 `xcode-select --install`                     | 安装 Visual Studio 2022 生成工具，勾选「使用 C++ 的桌面开发」。见 [Windows 指南](BUILDING_WINDOWS.md) |
| 开发版图标       | 首次启动生成带小老虎图标的 cldex.app，显示在 Dock | 直接使用 Electron 启动，窗口使用项目的 ICO 图标                                                       |
| 快捷键与菜单     | 常用 ⌘，应用菜单在屏幕顶部                        | 常用 Ctrl，默认使用系统标题栏                                                                         |
| 关闭最后一个窗口 | 应用留在 Dock，点击可重新打开。按 ⌘Q 退出         | 应用退出                                                                                              |

**语言和外观**　新配置默认简体中文。在「设置 → 常规 → 界面语言」切换 English。主题设置可调整面板配色，选择浅色、深色或跟随系统。重启保留选择。模型标识、命令、路径和用户内容保持原样。

## 试用产品页

[页面源码](site/)没有构建依赖。直接用浏览器打开 `site/index.html`，或在仓库根目录运行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory site`，访问 [localhost:8080](http://localhost:8080/)。Windows 可将 `python3` 换为 `py`。示例不会连接你的 SSH 主机或执行命令。

## 飞书配置

1. 打开设置中的扩展面板，开启飞书扩展并安装 CLI。
2. 填写自己申请的应用 App ID 和 App Secret，执行连接测试。
3. 在飞书开放平台申请所需 API 权限，并让应用身份或已授权用户获得目标文档、知识库及节点的访问权限。
4. 在项目文件侧栏选择目标知识库位置上传，或点击文档旁的下载按钮保存为 Markdown。

凭据保存在本机安全存储中，不应写入仓库。SSH 项目上传时，所选 Markdown / TXT 文档通过现有 SSH 连接读取，由本机飞书 CLI 创建在线文档，传输结束后删除临时副本。Markdown 传输上限为 10 MB，下载保存到当前本地或服务器项目根目录，不覆盖同名文件。实际可访问的内容取决于飞书应用及用户授权。

## 常用开发命令

```bash
npm run dev
npm run lint
npm run lint:eslint
npm test -- <测试文件路径>
npm run build:main
npm run build:renderer
npm run build:cli
```

`build` 系列命令用于编译开发产物。安装包构建与发布单独执行，不会因为提交代码而自动打包。

## 数据与安全

- 代理进程继承运行软件的用户权限，执行前请确认项目和指令可信。
- 不要提交 API Key、App Secret、SSH 私钥、会话内容或个人配置。
- Web Desktop 和远程控制链接具有访问权限，请勿公开分享。
- 默认不连接原项目的遥测、排行榜或固定链接中继服务。这些在线服务未作为 cldex 服务部署。
- 旧版本地数据通过兼容读取和非覆盖迁移保留，新建配置和工具使用 cldex 标识。

## 项目文档

- [贡献指南](CONTRIBUTING.md)
- [Windows 构建指南](BUILDING_WINDOWS.md)
- [架构说明](ARCHITECTURE.md)
- [主题说明](THEMES.md)
- [安全策略](SECURITY.md)
- [功能文档](docs/index.md)

## 代码与反馈

- [GitHub 仓库](https://github.com/caiqiyue/work-thread)
- [问题反馈与功能建议](https://github.com/caiqiyue/work-thread/issues)

## 许可证

使用 [AGPL-3.0](LICENSE) 许可证。原始代码来源和必要的版权归属保留在 [来源说明](UPSTREAM.md) 及相应许可证文件中。
