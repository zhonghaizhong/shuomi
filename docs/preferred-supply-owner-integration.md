# 硕米优选正式服务接入契约

本专项不开发硕米自营或生态服务，不改变现有优选客户端布局。

## 当前接入边界

Next.js BFF: POST /api/admin/preferred-supply。部署方必须提供真实的 HTTPS 业务服务完整地址 SHUOMI_PREFERRED_SUPPLY_ADMIN_URL。未配置返回 503。GitHub Pages 演示站不执行 Next.js 服务端路由，现有演示页面不可被视为已接入正式服务。

沿用服务端 Auth.js/ZITADEL session 及认证转发。不信任浏览器提交的用户、组织、权限、商品价格、库存、审核事实或发布凭证内容。BFF 只转发服务端 token 和严格校验的操作参数。业务 owner 必须独立验证 token、平台管理员权限和商品作用域；BFF 不替代领域授权。

## 业务 owner 应实现

| action | 参数 | 要求 |
| --- | --- | --- |
| categories | 无 | 返回品类、关联统计、当前版本 |
| category-change | expectedRevision, command | 事务内重新校验当前版本、商品归属和关联保护；记录审计 |
| products | query, page, pageSize, categoryId? | 在已授权范围内服务端查询，不读取跨组织私有信息 |
| preview | operation, productIds | 读取审核、供应资格、商品版本、价格、库存及履约真实数据；返回逐项问题与不可伪造的服务端 previewId |
| execute | previewId | 验证预检归属、有效期、操作权限及当前数据版本；事务内保存发布结果、执行记录与审计 |

上述为拟接入协议，不代表远程服务已实现。由业务 owner 在事务内调用或等价实现 selected-category-contract、preferred-publication-contract、preferred-publication-batch 的领域约束；预检记录、目录及结果必须持久化。批量失败项保持原状态；重试重新预检。现有历史订单继续使用成交快照。

正式客户端只读取 owner 已发布且有效的市场商品及品类，不使用浏览器演示配置作为生产事实。

## 接入验收

- 配置真实服务地址与认证环境；验证域名、token audience 及角色权限。
- 验证无权限、跨组织、失效预检和过期数据均被拒绝。
- 验证真实数据库持久化、并发事务及审核来源不可替换。
- 管理后台改用上述接口，客户端接入同一 owner 的已发布目录接口；不变更已确定的视觉和交互。
- 真实环境验证商品发布/撤回、采购、库存、售后、结算及历史订单保护后方可上线。

当前缺少可核实的业务 owner 地址及部署环境；尚未完成上述正式验收。
