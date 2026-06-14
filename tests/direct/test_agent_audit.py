import json


def test_create_claim_stores_task_and_pending_status(direct_vm, direct_deploy, direct_alice):
 contract = direct_deploy("contracts/agent_audit.py")
 direct_vm.sender = direct_alice

 contract.create_claim(
 "Build a landing page with hero, CTA, and pricing section",
 "https://example.com/transcript/1",
 "https://example.com/output/1",
 "Agent said it used browser + code tools",
 )

 claim = json.loads(contract.get_claim(0))
 assert claim["claim_id"] ==0
 assert claim["submitter"] == str(direct_alice)
 assert claim["task_spec"] == "Build a landing page with hero, CTA, and pricing section"
 assert claim["transcript_url"] == "https://example.com/transcript/1"
 assert claim["output_url"] == "https://example.com/output/1"
 assert claim["status"] == "PENDING"
 assert claim["authentic"] is False
 assert claim["effort_score"] ==0


def test_verify_claim_accepts_authentic_work_with_matching_logs(direct_vm, direct_deploy, direct_alice):
 contract = direct_deploy("contracts/agent_audit.py")
 direct_vm.sender = direct_alice
 contract.create_claim(
 "Create a landing page with hero, CTA, pricing, and responsive layout",
 "https://example.com/transcript/authentic",
 "https://example.com/output/authentic",
 "Must show meaningful work provenance",
 )

 direct_vm.mock_web(
 r".*transcript/authentic.*",
 {"status":200, "body": "Agent inspected requirements, created files, ran tests, fixed CSS, and deployed the page."},
 )
 direct_vm.mock_web(
 r".*output/authentic.*",
 {"status":200, "body": "Landing page with hero section, CTA button, pricing cards, and responsive CSS."},
 )
 direct_vm.mock_llm(
 r"(?s).*AgentAudit.*Create a landing page.*",
 json.dumps({
 "authentic": True,
 "effort_score":91,
 "verdict": "VERIFIED",
 "evidence_summary": "Transcript and output are consistent with meaningful implementation work.",
 "red_flags": [],
 }),
 )

 contract.verify_claim(0)
 claim = json.loads(contract.get_claim(0))

 assert claim["status"] == "VERIFIED"
 assert claim["authentic"] is True
 assert claim["effort_score"] ==91
 assert "consistent" in claim["evidence_summary"]


def test_verify_claim_rejects_fake_or_low_effort_work(direct_vm, direct_deploy, direct_bob):
 contract = direct_deploy("contracts/agent_audit.py")
 direct_vm.sender = direct_bob
 contract.create_claim(
 "Write a tested authentication module",
 "https://example.com/transcript/fake",
 "https://example.com/output/fake",
 "Require real implementation and tests",
 )

 direct_vm.mock_web(
 r".*transcript/fake.*",
 {"status":200, "body": "Agent only said done. No commands, no tests, no file changes."},
 )
 direct_vm.mock_web(
 r".*output/fake.*",
 {"status":200, "body": "A copied README snippet with no authentication code."},
 )
 direct_vm.mock_llm(
 r"(?s).*AgentAudit.*authentication module.*",
 json.dumps({
 "authentic": False,
 "effort_score":12,
 "verdict": "REJECTED",
 "evidence_summary": "Logs do not support the claimed implementation.",
 "red_flags": ["no tool evidence", "output missing requested code"],
 }),
 )

 contract.verify_claim(0)
 claim = json.loads(contract.get_claim(0))

 assert claim["status"] == "REJECTED"
 assert claim["authentic"] is False
 assert claim["effort_score"] ==12
 assert "no tool evidence" in claim["red_flags"]
