# Toilet Fairy

一个本地优先的移动端拉屎记录应用。打开网页后可以开始计时、结束后记录屎量/形态/颜色/备注，超过 10 分钟会声音提醒，之后每 2 分钟继续提醒。数据保存在浏览器 `localStorage`，支持统计图表、历史记录、CSV 和 HTML 报告导出。

支持 PWA 离线缓存。用手机浏览器打开后，可以添加到主屏幕当作本地 App 使用。

## 本地运行

静态文件版本，直接打开 `index.html` 即可。

也可以启动一个本地服务器：

```powershell
python -m http.server 4173
```

然后访问 `http://localhost:4173`。
