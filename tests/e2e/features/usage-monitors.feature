# language: zh-CN
# [INPUT]: 订阅额度与机器资源。
# [OUTPUT]: 桌面侧栏和标题栏的交互场景。
# [POS]: 桌面用量行为规格。
# [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
@electron @usage-monitors
功能: 桌面用量入口

  场景: 查看订阅额度与本机性能
    假如 桌面配置了返回订阅用量的本机程序
    那么 悬停额度圆环显示两个周期的剩余额度且点击进入用量统计
    并且 机器性能显示实时采样与数据盘明细
