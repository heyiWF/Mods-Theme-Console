# Mods Theme Console

一套管理面板，两套独立的主题与字体目录。为 [ClockMods Ultimate / Ultimate Compose](https://github.com/heyiWF/ClockMods) 和 [CalendarMods Pro](https://github.com/heyiWF/CalendarMods) 提供设计、协作、审核和发布工具。

**[完整使用指南（Markdown）](USER_GUIDE.md)** · [一次部署三个服务](#一次部署三个服务) · [备份与恢复](#维护升级与恢复)

| 角色 | 常用入口 |
| --- | --- |
| 开发者 | [创建作品](USER_GUIDE.md#library) · [画板工具](USER_GUIDE.md#editor) · [自定义字段速查](USER_GUIDE.md#fields) · [字体与长文本](USER_GUIDE.md#fonts) · [快捷键](USER_GUIDE.md#keys) |
| 运营人员 | [审核、上架与版本管理](USER_GUIDE.md#operate) · [原生模板与商店字体](USER_GUIDE.md#native) |
| 管理员 | [用户和权限](USER_GUIDE.md#accounts) · [排障](USER_GUIDE.md#fix) · [服务维护](USER_GUIDE.md#maintain) |

## 开发者工作台

[交互日历和主题专属设置](docs/studio-interactive.md) 涵盖日程向导、独立图层、横滑翻页、网页动作以及 Tyme-Enhanced 离线扩展。直接试用 [ClockMods 时钟](docs/planner-clock.mods)、[ClockMods 日历](docs/planner-calendar.mods) 或 [CalendarMods Pro](docs/planner-pro.mods) 的预览包。

开发者可用 12 套画板模板、67 款预设、动态历法与天气字段、Material 交互控件和多媒体设计多页面主题。竖屏和横屏可以分别排版，使用网格吸附、像素标尺、格式刷和设备预设检查效果。浏览器只上传变化的属性或必要的完整文档，服务端用压缩增量和校验摘要保存工作稿。投稿后，运营可以并排查看两个方向的商店缩略图，并打开对应的只读设计快照。

![横屏编辑与像素标尺](docs/guide-boards.png)

[Studio 技术参考](STUDIO.md) · [形状、材质和多段渐变](SURFACES.md) · [界面图标来源](static/SYMBOLS-NOTICE.txt) · [状态图标及许可](static/STATUS-NOTICES.txt) · [玻璃算法参考](static/GLASS-NOTICES.txt)

面板、登录页与编辑器均支持简体中文、繁體中文和 English。三个客户端默认关闭主题商店在线同步。仅显示网络状态且系统无法判断时，客户端可发起独立的 HTTPS 连通性检测，详见用户指南。可通过「导出 → 离线预览包 .mods」在对应的 Android 主题商店中打开预览，检查字体、材质、横竖屏和动态字段。设备模拟使用逻辑 DPI，最终效果应在目标机型上复核。

## 界面预览

以下截图来自浏览器自动化验收，使用两个后端的示例主题。面板初次部署不预装示例。

[桌面主题管理](docs/console-1440.png) · [桌面主题编辑器](docs/editor-1440.png) · [手机主题管理](docs/console-390.png) · [手机主题编辑器](docs/editor-390.png)

![统一主题管理](docs/console-1440.png)

## 一次部署三个服务

目标环境为一台 Linux 主机，具备 Git、Docker Engine、Compose v2 和访问 GitHub、Docker 镜像源、PyPI 的能力。需支持 docker compose up --wait。无需在宿主机安装 Python。仓库不附带默认密码和线上数据。

```sh
git clone https://github.com/heyiWF/Mods-Theme-Console.git
cd Mods-Theme-Console
sh deploy.sh up
sh deploy.sh status
```

首次启动时在终端输入至少 12 个字符的 admin 密码。已存在账号时不会覆盖。自动化部署可通过受保护的环境变量 OPS_BOOTSTRAP_PASSWORD 注入初始密码，在执行后立即清除。不要写到 Git、镜像或命令行。后续密码重置使用 user 命令。

脚本从两个配套仓库拉取 fetch.sh 固定的提交，在 vendor 目录分别构建三张镜像，等待健康检查通过。两个后端共享相同的接口约定，各自保留独立 SQLite 文件和版本历史。面板直接调用对应后端的发布和校验模块，所有写操作在同一台主机本地完成。无需给应用分发管理员密码。

| 服务 | 宿主机监听 | 默认命名卷 | 用途 |
| --- | --- | --- | --- |
| clock | 127.0.0.1:8765 | mods_clock | [ClockMods-Backend](https://github.com/heyiWF/ClockMods-Backend)，两个 Ultimate 分支共用 |
| calendar | 127.0.0.1:8766 | mods_calendar | [CalendarMods-Backend](https://github.com/heyiWF/CalendarMods-Backend)，Pro 主题包 |
| console | 127.0.0.1:8780 | mods_ops | 管理账号及会话密钥，同时挂载前两个卷 |

每个业务卷的 themes.sqlite3 包含公开快照、版本记录、已发布资源、私有草稿、草稿素材和操作记录。使用主机本地文件系统，避免在网络文件系统上共享 SQLite WAL。公开 API 不暴露管理操作和草稿资源。容器以 UID/GID 10001 运行，镜像根文件系统只读。上传素材和历史版本会占用持久卷，定期检查可用空间，备份时另预留数据库副本所需空间。

### 已有独立部署

先在各原仓库执行 sh deploy.sh backup，用 docker volume ls 核对两个数据卷的实际名称。停止原容器并保留卷。在面板仓库把 .env.example 复制为 .env，修改 CLOCK_VOLUME 和 CALENDAR_VOLUME 指向原卷名，原卷内应为 /data/themes.sqlite3。两个产品不得指向相同的卷。确认原数据库的 catalog.product 与应用匹配、目录属主允许 UID 10001 访问，再运行 sh deploy.sh up。若旧版是直接运行 CLI 产生的单个文件，应先用 SQLite 在线备份接口导出一致快照，再复制到新卷的 themes.sqlite3，不能只拷贝正在写入的主文件。

## 访问与应用接入

建议使用 SSH 隧道访问内部面板。在管理电脑执行以下命令，再打开 http://127.0.0.1:8780 登录。

```sh
ssh -N -L 8780:127.0.0.1:8780 user@server
```

对外只需 HTTPS 目录和资源路径。仓库提供 Caddyfile.example，按实际 DNS 和管理网络白名单修改域名与来源地址。示例假定 Caddy 在宿主机运行。若管理域名也使用 HTTPS，请在 .env 设置 COOKIE_SECURE=1 后重新执行 sh deploy.sh up。限制管理域名的访问来源，上传请求上限需至少 42 MiB，保持 /v1/assets 的二进制响应不被改写。请勿将管理入口直接暴露在公网。

| 构建目标 | Gradle 参数 |
| --- | --- |
| ClockMods ultimate、ultimate-compose | `-Pthemes.baseUrl=https://themes.example.org/clockmods` |
| CalendarMods pro | `-Pthemes.baseUrl=https://themes.example.org/calendarmods` |

基础地址末尾不带斜杠。启用后，客户端读取 /v2/catalog、/v1/designs/、/v1/fonts 和 /v1/assets/，旧目录 /v1/catalog 继续保留。不填写参数不会发起在线同步。两个服务使用不同路径，避免交叉缓存。外部反代需去掉应用前缀，保留 ETag、If-None-Match 和 304 响应。示例域名需要自行替换。

```sh
curl -fsS http://127.0.0.1:8780/health
curl -i http://127.0.0.1:8765/v1/catalog
curl -i http://127.0.0.1:8766/v1/catalog
```

## Studio 天气服务

天气请求优先使用 `https://weather.greenlandshadow.me`。遇到网络故障、超时、HTTP 408、5xx 或无法解析的 JSON 响应时，客户端会保留原路径和参数，改用 `https://clockmods-weather.ibristlecone.workers.dev` 重试一次。下一次请求仍优先使用主域名。两个入口共用每天 1,500 次的额度，收到 HTTP 429 时不重试。签名由 Worker 完成，客户端不会自动直连和风天气。运营面板与主题目录无需配置天气凭据。备用直连模式默认关闭，启用时由 Android 宿主逐次生成 15 分钟有效的 Ed25519 JWT。面板和导出的主题不接收私钥或 Token。编辑器使用本地样例，导出的主题只保存字段和图层。

1. 正常构建 ClockMods Ultimate、Ultimate Compose 或 CalendarMods Pro 即可。只有显式传入 `-Pqweather.direct=true` 才会读取相应 Android 项目的 `qweather.properties` 并编译本地签名代码。可用 `-Pqweather.file=/path/to/qweather.properties` 指定外部文件。**直连 APK 的私钥可被提取，请勿公开分发。**
2. 打开包含天气字段的主题，点击底部的城市按钮搜索并选城。客户端根据可见字段请求实况、未来 7 天或 24 小时预报。实况缓存 10 分钟，预报缓存 30 分钟，城市查询缓存 1 小时。仅在客户端保存所选城市。ClockMods 在「设置 → 天气」底部显示天气服务署名。CalendarMods 仅在查询过天气的对应主题版本的「样式设置 → 天气」底部显示署名。

## 运营操作

使用[操作指南](USER_GUIDE.md#operate)核对从投稿到上架的每一步。开发者提交的版本仅在审核通过并完成上架后进入公开目录。每个服务支持最多 200 个主题 ID，含下架项，目录上限 1 MiB。独立 CLI 可直接写入，容器和主机权限只授予受信任的运维人员。

![同一投稿的两种方向与审核操作](docs/guide-review.png)

## 账号与权限

```sh
sh deploy.sh user designer developer
sh deploy.sh user ops operator
sh deploy.sh user olivia editor
sh deploy.sh user reviewer01 reviewer
sh deploy.sh user admin admin
sh deploy.sh user olivia remove
```

管理员可直接在网页创建 developer、operator 和 admin，旧版分权账号继续有效。editor 负责创建、编辑、提交和删除未发布草稿。reviewer 负责审核、驳回、发布、下架和重新上架。admin 具有全部权限，可单人完成全部流程。若需要编辑与审核分离，日常使用不同的 editor、reviewer 账号，将 admin 作为受控维护账号。再次设置同名账号会更换角色与密码，并令旧会话失效。禁止移除最后一个管理员。登录会话有效 8 小时。账号配置位于 ops 卷，密码只保存哈希。登录限制为每个连接来源每分钟最多 10 次尝试，使用反向代理时可在代理层追加按来源限流。

## 维护、升级与恢复

```sh
sh deploy.sh logs
sh deploy.sh backup
sh deploy.sh upgrade
sh deploy.sh status
sh deploy.sh stop
```

- backup 通过 SQLite 在线备份接口导出两个数据库并逐个执行 integrity_check，连同账号和密钥写入 backups 下的 tar 文件。两个库分别保持一致，跨库无全局事务。需要完全一致的运营时间点时，请暂停面板和 CLI 写入。备份含私有素材、密码哈希和会话密钥，限制访问并加密存放到另一台主机。大目录请为容器 /tmp 配置充足的临时空间。
- upgrade 先备份、打印原面板提交号，再以 git pull --ff-only 更新，按 fetch.sh 锁定的后端提交重新构建。保留原提交、.env 和备份路径。只回退程序可执行 git switch --detach 旧提交号 后运行 sh deploy.sh up，确认数据库结构兼容。回到主线用 git switch main。修改后端锁定版本请先跑契约测试。
- stop 不删除数据卷。不使用 down -v。若主机或数据卷损坏，先停止整套服务，创建新的空卷名称并在 .env 覆盖三项名称，保留旧卷。确保本地仓库和备份来自同一可信部署。执行以下命令。

```sh
sh deploy.sh stop
# 在 .env 中指定三个新的空卷名
sh deploy.sh restore backups/实际备份文件.tar
sh deploy.sh up
```

恢复只接收预期的四个文件，验证数据库完整性、产品和账号数据。禁止向已有数据的卷覆盖。新主机上可先执行 sh fetch.sh 再执行 restore。恢复旧快照后先在隔离环境核对修订号，若低于已发布高水位，请从最新备份恢复或补齐丢失的历史并以更高版本发布，再放开流量。旧客户端会拒绝倒退或缺失历史 ID 的目录。

## 验收和排障

- GitHub Actions 检查两个后端固定提交、Compose 配置、事务、审核权限、资源隔离、备份恢复和浏览器表单。check_editor.py 用 Flask 测试响应验证桌面和手机布局。check_stack.py 只在 GitHub 临时运行器的新建空卷上执行，用 Chromium 登录实际面板，发布时钟、周历和图片主题，检查审核前后可见性、资源摘要、304、上下架，再由工作流备份并恢复到另一组三个空卷。不要在运营环境执行该测试。
- 首次上线在独立 Linux 测试环境核验空目录、上传、审核、发布、304、下架、重新上架、容器重启和新卷恢复。用设备分别检查两个 Ultimate 分支及 Pro 的选中主题、默认值、更新和断网回退。
- 服务未健康时查看 sh deploy.sh logs，检查卷名、UID 10001 读写权、镜像拉取及端口占用。登录失败先检查 COOKIE_SECURE、SSH 隧道和浏览器 Cookie。图片或字体上传失败时检查反代限制、文件格式与大小。服务正常但客户端未更新时核对 HTTPS 基础路径、目录 product、revision、主题版本、缓存头和本机网络。
