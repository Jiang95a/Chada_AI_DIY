"""Two independent roles review anonymous enrolment constraints, never a participant record."""
from time import perf_counter
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.services import audit
from app.services.llm_client import build_llm, call_structured


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class Candidate(Strict):
    category: Literal['identity', 'story', 'burden']
    affected: int = Field(ge=1, le=4)


class ReviewRequest(Strict):
    candidates: list[Candidate] = Field(min_length=1, max_length=20)
    priority: Literal['privacy', 'speed', 'participation']


class Proposal(Strict):
    selected: list[int] = Field(max_length=20)


class Decision(Strict):
    approved: list[int] = Field(max_length=20)


def _run(role, schema, instruction, data):
    started = perf_counter()
    ok = False
    try:
        client = build_llm(temperature=0, max_tokens=300, max_retries=0, timeout=12)
        result = call_structured(schema, system=instruction, user=data, llm=client, retries=0)
        ok = True
        return result, int((perf_counter() - started) * 1000)
    finally:
        audit.log_call(kind=role, latency_ms=int((perf_counter() - started) * 1000), ok=ok)


def review(req: ReviewRequest) -> dict:
    context = req.model_dump_json()
    plan, plan_ms = _run('design', Proposal,
        '你是校园活动策划。根据优先目标，从候选必填项中选出建议改为选填的零基序号。'
        'identity 是身份信息，story 是个人经历，burden 是额外负担；affected 为受影响的模拟角色数。'
        'privacy 优先身份和经历，speed 优先减少填表，participation 优先覆盖更多角色。不得添加字段。', context)
    selected = list(dict.fromkeys(plan.selected))
    if any(i < 0 or i >= len(req.candidates) for i in selected):
        raise ValueError('unknown candidate')
    decision, review_ms = _run('care_review', Decision,
        '你是独立的参与者权益审核员。只可批准策划已选中的零基序号，不能增加字段。'
        '允许学生不透露身份、拒绝公开经历。仅为追求速度但用途不明的 burden 项交由人工判断，不批准。',
        context + '\n策划提案：' + plan.model_dump_json())
    if not set(decision.approved).issubset(selected):
        raise ValueError('review expanded scope')
    return {'selected': selected, 'approved': [i for i in selected if i in decision.approved],
            'plan_ms': plan_ms, 'review_ms': review_ms}
