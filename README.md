# 超星学习通助手 · Xuexitong Study Assistant

**[安装油猴脚本 v0.4.21](https://raw.githubusercontent.com/OrbitLoom27/Xuexitong-Study-Assistant/main/xuexitong.user.js)**　·　[打开学习通](https://i.chaoxing.com/base)　·　[查看源码](./xuexitong.user.js)　·　[反馈问题](https://github.com/OrbitLoom27/Xuexitong-Study-Assistant/issues/new)

忘了网课学到哪一章？这款**学习通油猴脚本**会根据课程目录里的任务点，打开第一个未完成的章节。看视频、翻课件、读图书都**无需 API Key**。章节练习可选用阿里云百炼的 DeepSeek 模型。

*A Tampermonkey userscript for Chaoxing Xuexitong with chapter tracking, video playback and optional DeepSeek support for practice questions.*

## 第一次使用

1. 给浏览器安装 [Tampermonkey（篡改猴）](https://www.tampermonkey.net/)，点击上方的「安装油猴脚本」，在扩展里确认安装。
2. 打开[学习通个人空间](https://i.chaoxing.com/base)，找到右下角的助手面板。只想看课时，按下图关闭「AI 答题」「自动提交」和「自动登录」。想听讲解时，取消勾选「静音播放」。
3. 点击「开始 / 继续」。需要停下时点「暂停」，想知道停在哪一步就展开「运行记录」。

<p align="center">
  <img src="./docs/panel.png" width="348" alt="学习通助手面板示例，仅勾选静音播放，已关闭 AI 答题、自动提交和自动登录">
</p>

> [!IMPORTANT]
> 上图是推荐设置。首次安装时，自动登录、AI 答题和自动提交默认开启。**关闭自动提交只对当前标签页生效**，新开标签页时请重新检查。启用 AI 会将题目和相关图片发送到阿里云百炼，请遵守课程和平台规则。脚本识别到考试页面会暂停。

## 可以用它做什么？

| 学习场景 | 助手会做什么 |
| --- | --- |
| 找到漏学的章节 | 按课程目录检查任务点，跳过已完成章节。页面状态不明确时暂停，方便手动核对。 |
| 看网课视频 | 以 1 倍速播放，可选静音。遇到缓冲会尝试从当前位置恢复，播完后等待平台确认进度。 |
| 阅读课件和图书 | 滚动课件、翻阅图书。面板出现「定位图书」时，点击即可回到阅读器。 |
| 做章节练习 | 可选用阿里云百炼 DeepSeek 辅助处理章节测验和视频互动题，支持单选、多选和判断题。 |

## 可选功能与常见问题

<details>
<summary><strong>如何配置 DeepSeek？题目会发到哪里？</strong></summary>

1. 展开「百炼 DeepSeek 设置」，输入自己的**阿里云百炼 API Key**，点「保存 Key」。密钥由脚本管理器保存，无需修改源码。
2. 点击「测试连接」会发送一条简短的模型请求，可能产生费用。连接成功后勾选「AI 答题」，建议保持「自动提交」关闭，逐题核对。
3. 使用 AI 时，脚本会把题目、选项和相关图片发送到阿里云百炼（`dashscope.aliyuncs.com`），当前模型为 `deepseek-v4.1-flash`。只在课程允许、你有权发送这些内容时启用。模型可能答错。

</details>

<details>
<summary><strong>视频没播放，或任务点一直没更新怎么办？</strong></summary>

先展开「运行记录」。如果浏览器阻止自动播放，手动点一次视频的播放按钮，再点「开始 / 继续」。如果已经播完但任务点仍未更新，请回课程目录核对平台记录。遇到需要手动完成的互动题，先处理题目再继续。

</details>

<details>
<summary><strong>Windows 上怎么用 Edge 直接启动？</strong></summary>

先在 Edge 中安装脚本，再下载并运行 [双击启动学习通.cmd](./双击启动学习通.cmd)。它会打开个人空间并直接启动助手，**同时重新开启自动提交**。希望先核对答案时，请从上方「打开学习通」进入并检查设置。

</details>

## 反馈与测试

遇到问题时，请在 [Issues](https://github.com/OrbitLoom27/Xuexitong-Study-Assistant/issues) 附上浏览器、脚本版本、复现步骤和脱敏后的运行提示。请勿公开密钥、账号、学号或带个人参数的课程链接。

开发者可用 Node.js 24 在仓库根目录运行 `node --test`。[离线测试](./tests) 使用模拟页面和接口，无需登录或提供密钥。

如果它帮你找到了漏学的章节，欢迎在右上角点个 ⭐ **Star**，下次也方便从收藏里找到它。
