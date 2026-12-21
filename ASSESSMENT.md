# 知衡第三版问卷与反馈设计

本产品按一次性测评设计。所有后续选择首次生成报告时就可查看，用户可以打印带走，无需打卡、等待回访或重新提交健康信息。

## 实际问卷和结果参考

| 公开资料 | 观察 | 知衡的取舍 |
| --- | --- | --- |
| [NHS Healthy Choices Quiz 结果说明](https://www.nhs.uk/better-health/healthy-choices-quiz/your-quiz-score-explained/) | 输出分领域反馈，动机问题不计入总分 | 区分自报行为和执行障碍。时间与动力只影响实施方案，不扣健康分 |
| [英国全科体力活动问卷，第 7 页](https://www.bishopswalthamsurgery.nhs.uk/wp-content/uploads/2021/05/New-Patient-Registration-v14.8-Ardens-FULL.pdf#page=7) | 工作类型与过去一周的实际活动分开询问 | 工作类型和运动次数供原能量模型使用。有氧时长单独反馈，避免用次数推断达标 |
| [CSIRO Healthy Diet Score](https://www.csiro.au/en/research/health-medical/diets/csiro-healthy-diet-score) 与 [NCI 饮食调查题例](https://cancercontrol.cancer.gov/sites/default/files/2020-06/fab_codebook_v8.pdf#page=153) | 具体食物的摄入频率有助于定位饮食选择 | 询问过去七天午晚餐都有蔬菜的天数、喝甜饮的天数。频率不能推断摄入克数或营养缺乏 |

以上为公开题例和结果规则调研。知衡没有采用原量表的评分或临床验证结论。

## 行动如何生成

1. 先通过原有适用条件检查。仅基础报告的情况不生成行动计划。旧问卷没有采集的字段与不确定答案不作为优点或问题。
2. 服务端在 health.ts 的 makePlan 中按回答安排优先顺序。例如一周有 3 天以上因忙漏餐，先解决容易错过的那一餐。没有频繁漏餐且一周有 4～7 天喝甜饮时，优先改变饮品默认选择。体重偏低且希望增重时会考虑加餐。排序数字只用于选择显示顺序，不是医学风险分值。
3. 根据备餐地点给出家中、食堂、餐馆或外卖的不同选择。时间不足、动力不足和中断后难以坚持分别匹配提前准备、同伴支持和日历提醒。
4. 第 2、4、6 天各试一次。第 7 天按 0 次、1～2 次、3 次完成选择简化、复用或扩展。这里衡量能否执行，不评判减重效果。未要求一周后重新测量或上传数据。

## 依据与限制

饮食建议参考[中国居民膳食指南核心推荐](https://wjw.fujian.gov.cn/ztzl/jkjy/jkzgxd/202206/t20220615_5930367.htm)、[规律进餐与饮水](https://wjw.hubei.gov.cn/bmdt/jkhb/spyy/202205/t20220520_4135831.shtml)及 [NHS 增重建议](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/)。活动参考 [WHO 成年人身体活动建议](https://www.who.int/europe/news-room/fact-sheets/item/physical-activity/) 与 [CDC 强度谈话测试](https://www.cdc.gov/physical-activity-basics/measuring/)。问卷没有采集完整病史、食物过敏、运动禁忌或实际摄入量。首周安排与分档是产品设计，不能据此诊断疾病或替代个体治疗方案。
