# 硕米优选正式服务接入契约

本专项不开发硕米自营或生态服务，不改变现有优选客户端布局。

## 最新开发范围更正

正式后端在本仓库 zhonghaizhong/shuomi 内开发；不得将上游参考仓库当作用户的正式后端。现有代理是接入边界，不是已运行的业务服务。本轮新增 preferred-owner-database.ts：使用 Node SQLite 的独立持久化文件，保存优选品类、发布状态、预检及执行记录和审计，显式初始化，事务与版本冲突保护。数据库选型为初始单节点部署方案，需使用持久化卷；多节点或更大规模部署需另行确认共享数据库方案。当前尚未配置生产路径、运行数据库初始化或启用任何正式写入接口；真实商品审核、供应商资格、核价、库存、履约及权限适配仍待开发。不能用演示数据充当正式来源，也不能让现有供应市场和新增 owner 各自发布同一商品。后续正式接线需统一写入权与读取权。

## 当前接入边界（既有代理设计，待同仓服务实现后接线）

Next.js BFF: POST /api/admin/preferred-supply。仅在 LISTINGKIT_SUPPLY_MARKET_ENABLED 与 SHUOMI_PREFERRED_SUPPLY_ADMIN_ENABLED 都为 true 且配置真实 HTTPS 扩展服务地址 SHUOMI_PREFERRED_SUPPLY_ADMIN_URL 时开放。扩展地址必须与 LISTINGKIT_SERVICE_API_BASE 同源，且位于 /api/v1/admin/supply-market/ 下。未配置或不符合条件返回 503。GitHub Pages 演示站不执行 Next.js 服务端路由，现有演示页面不可被视为已接入正式服务。

沿用服务端 Auth.js/ZITADEL session 及认证转发。不信任浏览器提交的用户、组织、权限、商品价格、库存、审核事实或发布凭证内容。BFF 只转发服务端 token 和严格校验的操作参数。使用已配置的可信站点来源与 X-Expected-User-ID 比对当前 session；后者仅用于检测身份变化，不能作为权限依据。输入与返回采用限长严格 JSON 校验。业务 owner 必须独立验证 token、平台管理员权限和商品作用域；BFF 不替代领域授权。

## 已核实的既有正式供应市场接线

现有 /api/admin/supply-market/[...path] 与 /api/workbench/supply-market/[...path] 由 supply-market-route / supply-market-proxy 处理，使用 LISTINGKIT_SUPPLY_MARKET_ENABLED 与 LISTINGKIT_SERVICE_API_BASE。现有严格契约已有审核、发布、撤销、发布历史和按幂等键核实；正式专员入口 /workbench/supply/operator，正式优选目录 /workbench/supply/selected。现有发布记录是唯一权威，新增自主品类及全条件预检必须由同一领域 owner 扩展，而非创建平行目录。现有契约没有自主品类 ID、库存账本/履约批准版本及批量发布预检接口，不允许凭当前发布能力推断新规则已经接通。新 BFF 是尚未启用的扩展入口；只有确认同一 owner 已实现扩展协议且不会绕开旧发布路径后才能配置启用。现有正式发布路径也须纳入同一套校验。GitHub 已连接的三个仓库中尚未确认独立的硕米 owner 服务源码及部署环境，不能核实远端实际执行和数据库。

## 业务 owner 应实现

| action | 参数 | 要求 |
| --- | --- | --- |
| categories | 无 | 返回品类、关联统计、当前版本 |
| category-change | expectedRevision, command | 事务内重新校验当前版本、商品归属和关联保护；记录审计 |
| products | query, page, pageSize, categoryId? | 在已授权范围内服务端查询，不读取跨组织私有信息 |
| preview | operation, productIds | 读取审核、供应资格、商品版本、价格、库存及履约真实数据；返回逐项问题与不可伪造的服务端 previewId |
| execute | previewId | 验证预检归属、有效期、操作权限及当前数据版本；事务内保存发布结果、执行记录与审计 |

响应契约（同样为待 owner 确认的协议）：

- categories / category-change: {revision, items:[{id,name,sort,enabled,productCount}]}；变更成功须返回预期版本加一。
- products: {page,pageSize,total,items:[{id,name,categoryId,status,revision}]}，categoryId 可为 null，status 为 pending/published/withdrawn/blocked。
- preview: {previewId,operation,lines:[{productId,issues}]}，逐款与所请求编号匹配。
- execute: {previewId,results:[{productId,status:"success",publicationRevision} 或 {productId,status:"blocked",reason}]}，匹配原预检编号。
- 上游非预期返回、连接异常或超时若发生在已发出的变更请求中，返回 outcome_unknown。不得直接重发：先核实最新品类版本或原预检执行结果；owner 必须保证同一 previewId 的执行幂等，并提供持久化结果核实。当前尚未接入正式核实入口。

上述为拟接入协议，不代表远程服务已实现。由业务 owner 在事务内调用或等价实现 selected-category-contract、preferred-publication-contract、preferred-publication-batch 的领域约束；预检记录、目录及结果必须持久化。批量失败项保持原状态；重试重新预检。现有历史订单继续使用成交快照。

正式客户端只读取 owner 已发布且有效的市场商品及品类，不使用浏览器演示配置作为生产事实。

## 接入验收

- 配置真实服务地址与认证环境；验证域名、token audience 及角色权限。
- 验证无权限、跨组织、失效预检和过期数据均被拒绝。
- 验证真实数据库持久化、并发事务及审核来源不可替换。
- 管理后台改用上述接口，客户端接入同一 owner 的已发布目录接口；不变更已确定的视觉和交互。
- 真实环境验证商品发布/撤回、采购、库存、售后、结算及历史订单保护后方可上线。

当前缺少可核实的业务 owner 地址及部署环境；尚未完成上述正式验收。
