# creative-planet-custom-test

## 航行日志同步

此仓库发布已经构建的测试版，保留测试版自己的自定义活动、项目阶段、目标及数据库。航行日志与正式版共用版面，仍调用测试版自己的统计和读写。

基于此更新前的静态入口和 TypeScript 5.9.x 可重建：
`VOYAGE_TYPESCRIPT=/path/to/typescript node scripts/build-voyage-logbook.cjs ../creative-planet-v2-preview .`
使用索引仍引用 `index-D-DRSgVZ.js` 的原版作为输入。保留原 bundle 供回滚，不覆盖.

## 第二阶段：个人设置（test 版）

- 首页的「设置」不改变五个主导航。我的星球管理昵称和首页题字，预览不写入；默认手绘保留，主页末的赠语为独立手绘素材。
- 我的目标管理核心的时长、节点、天数及辅助习惯。核心目标按生效周存 `appState.goals`；已保存的本周日志禁止事后改目标。新增日志会保存 `coreGoalSnapshot`；没有旧快照的记录依照当时可得的目标有效周，不推测丢失的数据。
- 自定义习惯和独立打卡存 `appState.phase2.habits`；习惯记录存稳定 ID 和写入时的名称。原有健身仍只写一次原 `sessions`。多选计划写到原 `weekPlans` 行的 `habitIds`；计划不会成为打卡。
- 创作活动删除后保留分类 ID（软删除）；旧记录保留名称、记录时的图标和计时统计口径。可以另建同名分类；项目专属分类仍在项目中管理。
- 沿用当前 IndexedDB Dexie v1（`creativePlanetCustomizationPreview`），未增加数据表，未向外发送数据，无注册、同步或新增依赖。V2 JSON 仍含原五表；新配置自动随 `appState` 和 `weekPlans` 导出。旧 V2 缺新字段时读默认值。恢复前确认替换，原五表在同一事务内恢复；旧版 appState 中的活动、项目阶段、目标等会保留。
- 此仓库从初始提交起只保留部署代码，保留已发布的旧 bundle 与原版行为。新增可维护源文件在 `phase2/`，`scripts/build-phase2.py` 从固定旧入口生成新版静态入口和日志，不直接编辑旧成品。发布仅限 test。
- 重建：`python scripts/build-phase2.py`。测试：`python scripts/build-phase2.py --test-api` 后运行 `node --test phase2/*.test.mjs phase2/tests/*.test.mjs`（IndexedDB 测试依赖 Dexie 和 fake-indexeddb）。不发布测试接口。
