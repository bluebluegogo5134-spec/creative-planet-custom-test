# creative-planet-custom-test

## 航行日志同步

此仓库发布已经构建的测试版，保留测试版自己的自定义活动、项目阶段、目标及数据库。航行日志与正式版共用版面，仍调用测试版自己的统计和读写。

基于此更新前的静态入口和 TypeScript 5.9.x 可重建：
`VOYAGE_TYPESCRIPT=/path/to/typescript node scripts/build-voyage-logbook.cjs ../creative-planet-v2-preview .`
使用索引仍引用 `index-D-DRSgVZ.js` 的原版作为输入。保留原 bundle 供回滚，不覆盖.
