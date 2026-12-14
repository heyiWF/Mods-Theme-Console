# Mods Theme Console

为 [ClockMods Ultimate / Ultimate Compose](https://github.com/heyiWF/ClockMods) 和 [CalendarMods Pro](https://github.com/heyiWF/CalendarMods) 提供统一的主题运营后台。一个面板管理两个独立目录。支持图形化配色、图片与字体上传、JSON 导入导出、草稿、审核、驳回、发布、上下架、版本回退草稿与操作记录。

## 开发者工作台

[账号与权限、编辑器操作、动态字段、设备模拟及发布协议](STUDIO.md)

管理员在「用户管理」邀请成员。开发者可在私人主题库中拖放图层、上传素材、共享作品并投稿。运营人员可查看审核快照、处理上架下架并查阅统计。三个 Android 客户端默认离线，完整自由图层另有版本化 API，现有原生模板只读取兼容样式。

编辑器提供 [12 套模板与 61 款 Material 风格预设](STUDIO.md#material-风格元素)，用表盘、月历、周历、进度和造型组合只读主题。支持[选区字体和字号、时间冒号对齐、溢出滚动与三类文字动画](STUDIO.md#选区样式分类与溢出)。开发者可填写主题简介，投稿前会提示未在商店上架的推荐字体。运营在 [字体商店](STUDIO.md#推荐字体和主题详情) 核实许可后独立上架字体。

[形状、材质和渐变](SURFACES.md) 介绍 35 种 AndroidX 轮廓、模糊玻璃、Fluent 亚克力和最多 16 个色标的渐变。登录页、工作台与画板均可切换简体中文、繁體中文和 English。

液态玻璃支持 WebGL 2 与 CPU 回退，可对照经典与增强折射，调整色散、反射、深度和中心放大。选择「导出 → 离线预览包 .mods」，即可在三个 Android 分支的主题商店中打开预览。[操作说明和渲染测试](STUDIO.md#增强折射与材质对照) · [开源实现与许可](static/GLASS-NOTICES.txt)

![时钟设计与表盘预设](docs/studio-editor.png)

[玻璃参数](docs/studio-lens.png) · [模板选择](docs/studio-gallery.png) · [经典时钟](docs/studio-clock.png) · [ClockMods 日历](docs/studio-calendar.png) · [CalendarMods 日历](docs/studio-pro.png)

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

基础地址末尾不带斜杠。客户端会追加 /v1/catalog 和 /v1/assets/{sha256}。不填写参数不会发起在线同步。两个服务使用不同路径，避免交叉缓存。外部反代需去掉应用前缀，保留 ETag、If-None-Match 和 304 响应。示例域名需要自行替换。

```sh
curl -fsS http://127.0.0.1:8780/health
curl -i http://127.0.0.1:8765/v1/catalog
curl -i http://127.0.0.1:8766/v1/catalog
```

## 运营操作

1. 登录后在「主题管理」按产品、状态筛选，支持标题、ID、作者和模板搜索。右上角「新建主题」选择产品。ClockMods 同时包含时钟与日历模板，CalendarMods 包含 Pro 的 11 种模板。
2. 编辑主题名、作者、稳定 ID 和版本。ClockMods 时钟使用 remote.clock. 前缀，日历和 Pro 使用 remote.calendar.。ID 使用小写英文字母和数字，分段可用点或连字符。首次版本一般为 1。同一 ID 后续版本必须递增，不能更换渲染器。不同产品的 ID 空间相互独立。
3. 仅勾选需要改变的属性。颜色格式为 #AARRGGBB，ClockMods 时钟颜色需完全不透明。配色示意用于快速检查色值。最终排版、字体和动态效果需在 Android 预览页核实。也可导入 vendor 下相应仓库 examples/theme.json，或直接编辑右侧 JSON 并点击「应用 JSON」。
4. Pro 图片模板可附加 PNG、JPEG、WebP，最大 8 MiB、6400 万像素。v2 起可配置 8 个以内的 TTF/OTF 字体，单个最大 16 MiB、合计最大 32 MiB。字体 ID 用小写英文开头，可含数字、连字符。默认字体填 template 或已声明的字体 ID。v3 可声明翻页动画、交互日历和通胜节日版式。JSON 导出只包含描述，图片与字体需单独保留。
5. 「保存草稿」后核对作者、素材来源、授权、颜色和版本，点击「提交审核」。草稿和素材此时不出现在公开 API。编辑账号不能审核。审核账号可查看主题描述、旧版本对照、图片及资源摘要，选择通过或填写原因驳回。驳回后编辑、保存、重新提交。
6. 审核通过后处于「待上架」，点击「上架」才写入公开快照。面板会再次校验版本与资源。发布、目录修订号、审核状态和审计记录在同一事务提交。若有人先发布了更高版本，请驳回并调整当前草稿。刷新页面可获取最新状态。
7. 已发布主题点「版本」查看历史。创建新版本会复用旧素材，同时提升版本号。回退时从目标旧版创建新草稿，经审核后用更高版本发布。不要直接降低 version 或 revision。
8. 下架仅从推荐中移除，用户既有安装和已发布的资源仍可使用。重新上架无需提高版本。ClockMods 同步后直接更新已安装配色，Pro 在商店点「更新」才下载新包；用户已修改的样式优先。
9. 「操作记录」跨产品显示最近 200 次面板操作，时间为 UTC。每个服务当前支持最多 200 个主题 ID，含下架项，完整 JSON 快照上限 1 MiB。通过独立 CLI 发布会绕过面板流程，仅给受信任的运维人员主机和容器权限。

### 用示例跑通一次流程

在全新的测试环境登录面板，选择 ClockMods 并导入 [薄荷轨道](https://github.com/heyiWF/ClockMods-Backend/blob/main/examples/theme.json)。保存、提交、审核通过后，公开目录仍为空。首次点击上架后，确认 clockmods 的 revision 变成 1，calendarmods 保持为 0。两个 Ultimate 分支分别同步目录，在时钟商店找到并安装薄荷轨道。

在版本记录中选「创建新版本」，保留 ID 和模板，修改强调色后发布。下一次同步应继承新强调色，保留原安装位置和个人修改过的其他属性。下架后推荐页应隐藏该主题，已安装页仍可使用。

对 CalendarMods 可使用 [青湾](https://github.com/heyiWF/CalendarMods-Backend/blob/main/examples/theme.json) 作为起点，勾选附带图片并上传可分发的素材。测试默认填充和个人覆盖，发布新版本后在推荐页点击「更新」。模拟下载中断时，旧版应保持可用。可对比公开目录中的摘要和下载字节的 SHA-256。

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
