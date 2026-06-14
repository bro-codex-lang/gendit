# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

from genlayer import *
import json


class AgentAudit(gl.Contract):
    next_claim_id: u64
    claims: TreeMap[u64, str]

    def __init__(self):
        self.next_claim_id = u64(0)

    def _clamp(self, value: str, max_len: int) -> str:
        text = (value or "").strip()
        if len(text) > max_len:
            return text[:max_len]
        return text

    def _clean_spaces(self, value: str) -> str:
        text = (value or "").replace("\n", " ").replace("\r", " ").strip()
        while "  " in text:
            text = text.replace("  ", " ")
        return text

    def _extract_json(self, value: str) -> str:
        text = (value or "").strip()
        first = text.find("{")
        last = text.rfind("}")
        if first != -1 and last != -1 and last > first:
            text = text[first:last + 1]
        text = text.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'")
        return self._clean_spaces(text)

    def _decode_body(self, response) -> str:
        body = response.body
        if isinstance(body, bytes):
            return body.decode("utf-8")
        return str(body)

    def _empty_claim(self) -> str:
        return json.dumps({
            "claim_id": 0,
            "submitter": "",
            "task_spec": "",
            "transcript_url": "",
            "output_url": "",
            "notes": "",
            "status": "MISSING",
            "authentic": False,
            "effort_score": 0,
            "verdict": "MISSING",
            "evidence_summary": "",
            "red_flags": "",
        }, separators=(",", ":"))

    def _load_claim(self, claim_id: int):
        return json.loads(self.claims[u64(int(claim_id))])

    def _save_claim(self, claim):
        self.claims[u64(int(claim["claim_id"]))] = json.dumps(claim, separators=(",", ":"))

    def _parse_score(self, value) -> int:
        try:
            score = int(value)
        except Exception:
            score = 0
        if score < 0:
            score = 0
        if score > 100:
            score = 100
        return score

    def _red_flags_text(self, value) -> str:
        if isinstance(value, list):
            return self._clamp(", ".join(str(flag) for flag in value), 500)
        return self._clamp(str(value or ""), 500)

    def _normalize_verdict(self, raw):
        score = self._parse_score(raw.get("effort_score", 0))
        authentic = bool(raw.get("authentic", False))
        verdict = "VERIFIED" if authentic else "REJECTED"
        if str(raw.get("verdict", verdict)).upper() == "REJECTED":
            verdict = "REJECTED"
            authentic = False
        return {
            "authentic": authentic,
            "effort_score": score,
            "verdict": verdict,
            "evidence_summary": self._clamp(str(raw.get("evidence_summary", "")), 700),
            "red_flags": self._red_flags_text(raw.get("red_flags", "")),
        }

    def _fallback_verdict(self, claim, err: str):
        same_url = claim.get("transcript_url", "") == claim.get("output_url", "")
        if same_url:
            summary = "Transcript and output URLs are identical, so provenance cannot be trusted."
            flags = "same transcript and output URL"
        else:
            summary = "AI verification failed before validators could produce a trusted provenance verdict."
            flags = self._clamp(err, 240)
        return {
            "authentic": False,
            "effort_score": 0 if same_url else 15,
            "verdict": "REJECTED",
            "evidence_summary": summary,
            "red_flags": flags,
        }

    @gl.public.write
    def create_claim(
        self,
        task_spec: str,
        transcript_url: str,
        output_url: str,
        notes: str,
    ):
        claim_id = int(self.next_claim_id)
        self.next_claim_id = u64(claim_id + 1)
        self._save_claim({
            "claim_id": claim_id,
            "submitter": str(gl.message.sender_address),
            "task_spec": self._clamp(task_spec, 1600),
            "transcript_url": self._clamp(transcript_url, 500),
            "output_url": self._clamp(output_url, 500),
            "notes": self._clamp(notes, 800),
            "status": "PENDING",
            "authentic": False,
            "effort_score": 0,
            "verdict": "PENDING",
            "evidence_summary": "",
            "red_flags": "",
        })

    @gl.public.view
    def get_claim(self, claim_id: int) -> str:
        try:
            return self.claims[u64(int(claim_id))]
        except Exception:
            return self._empty_claim()

    @gl.public.view
    def get_claim_count(self) -> int:
        return int(self.next_claim_id)

    @gl.public.write
    def verify_claim(self, claim_id: int):
        claim_key = u64(int(claim_id))
        claim = self._load_claim(claim_id)
        if claim.get("status") != "PENDING":
            raise gl.vm.UserError("claim already verified")

        def leader_fn():
            transcript_response = gl.nondet.web.get(claim.get("transcript_url", ""))
            output_response = gl.nondet.web.get(claim.get("output_url", ""))
            transcript = self._decode_body(transcript_response)
            output = self._decode_body(output_response)

            prompt = f"""
You are AgentAudit, a GenLayer adjudicator for AI-agent work provenance.

Goal: decide whether the claimed work is authentic, meaning the execution evidence reasonably supports that the agent or worker actually performed meaningful work matching the task, instead of faking logs, copying unrelated output, or submitting low-effort work.

Task spec:
{claim.get("task_spec", "")}

Submitter notes:
{claim.get("notes", "")}

Execution transcript / tool logs:
{transcript}

Final output / deliverable:
{output}

Evaluate consistency between task, logs, and output. Look for evidence of real steps, tool use, revisions, tests, or implementation details. Penalize missing evidence, contradictions, copied/unrelated output, or shallow "done" claims.

Respond only as JSON with this exact shape:
{{
 "authentic": true or false,
 "effort_score": integer from 0 to 100,
 "verdict": "VERIFIED" or "REJECTED",
 "evidence_summary": "short reason",
 "red_flags": ["short flag", "short flag"]
}}
"""
            result = gl.nondet.exec_prompt(prompt, response_format="json")
            if not isinstance(result, dict):
                result = json.loads(self._extract_json(str(result)))
            return self._normalize_verdict(result)

        def validator_fn(leaders_res):
            if not isinstance(leaders_res, gl.vm.Return):
                return False
            my_result = leader_fn()
            leader_result = leaders_res.calldata
            if bool(my_result["authentic"]) != bool(leader_result["authentic"]):
                return False
            if str(my_result["verdict"]) != str(leader_result["verdict"]):
                return False
            return abs(int(my_result["effort_score"]) - int(leader_result["effort_score"])) <= 15

        try:
            verdict = gl.vm.run_nondet_unsafe(leader_fn, validator_fn)
        except Exception as err:
            verdict = self._fallback_verdict(claim, str(err))

        claim["status"] = str(verdict["verdict"])
        claim["authentic"] = bool(verdict["authentic"])
        claim["effort_score"] = self._parse_score(verdict["effort_score"])
        claim["verdict"] = str(verdict["verdict"])
        claim["evidence_summary"] = self._clamp(str(verdict["evidence_summary"]), 700)
        claim["red_flags"] = self._clamp(str(verdict["red_flags"]), 500)
        self.claims[claim_key] = json.dumps(claim, separators=(",", ":"))
