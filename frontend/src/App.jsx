import React, { useMemo, useState } from "react";
import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { CONTRACT_ADDRESS, buildClaimSummary, formatClaimCount, validateClaimForm } from "./lib.js";
import "./styles.css";

const initialForm = {
  taskSpec: "",
  transcriptUrl: "",
  outputUrl: "",
  notes: "",
};

const DEMO_PRESETS = [
  {
    label: "Security README",
    taskSpec: "Write a comprehensive README for a multi-chain smart contract security oracle. It must explain the architecture, supported chains, AI consensus flow, and include a quick-start guide.",
    transcriptUrl: "https://raw.githubusercontent.com/Doppler2u/sentinel/main/contracts/sentinel.py",
    outputUrl: "https://raw.githubusercontent.com/Doppler2u/sentinel/main/README.md",
    notes: "Transcript is contract source code showing implementation work. Output is the final README deliverable.",
  },
  {
    label: "Grant Evaluator",
    taskSpec: "Build a GenLayer Intelligent Contract that evaluates GitHub repositories for open-source grant eligibility using AI consensus.",
    transcriptUrl: "https://raw.githubusercontent.com/Doppler2u/autogrant/main/contracts/autogrant.py",
    outputUrl: "https://raw.githubusercontent.com/Doppler2u/autogrant/main/README.md",
    notes: "Transcript is Python contract source. Output is the project README.",
  },
  {
    label: "Weak Claim",
    taskSpec: "Write a production-ready Solidity ERC-20 token contract with mint, burn, pause, and full test coverage.",
    transcriptUrl: "https://raw.githubusercontent.com/Doppler2u/sentinel/main/README.md",
    outputUrl: "https://raw.githubusercontent.com/Doppler2u/sentinel/main/README.md",
    notes: "Intentional mismatch. Transcript and output are the same file and do not match the task.",
  },
];

export default function App() {
  const [walletAddress, setWalletAddress] = useState("");
  const [contractAddress, setContractAddress] = useState(CONTRACT_ADDRESS);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [claimId, setClaimId] = useState("0");
  const [claimCount, setClaimCount] = useState(null);
  const [claim, setClaim] = useState(null);
  const [status, setStatus] = useState("Ready. Connect a wallet to submit or inspect claims.");
  const [busy, setBusy] = useState(false);
  const [txHistory, setTxHistory] = useState([]);

  const addTx = (hash, label) => {
    setTxHistory((prev) => [{ hash, label, time: new Date().toLocaleTimeString() }, ...prev]);
  };

  const client = useMemo(() => {
    if (!walletAddress || typeof window === "undefined" || !window.ethereum) return null;
    return createClient({ chain: studionet, provider: window.ethereum, account: walletAddress });
  }, [walletAddress]);

  async function connectWallet() {
    if (!window.ethereum) {
      setStatus("MetaMask not found. Install MetaMask and switch to GenLayer StudioNet.");
      return;
    }

    setBusy(true);
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      const account = accounts?.[0];
      if (!account) throw new Error("No account returned by wallet");
      setWalletAddress(account);
      setStatus(`Connected ${shortAddress(account)}. Use StudioNet for transactions.`);
    } catch (error) {
      setStatus(error.message || "Wallet connection failed");
    } finally {
      setBusy(false);
    }
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function createClaim(event) {
    event.preventDefault();
    const validation = validateClaimForm(form);
    setFormErrors(validation.errors);
    if (!validation.valid) return;
    if (!client) {
      setStatus("Connect MetaMask before submitting a claim.");
      return;
    }

    setBusy(true);
    try {
      setStatus("Submitting claim transaction...");
      const hash = await client.writeContract({
        address: contractAddress,
        functionName: "create_claim",
        args: [form.taskSpec.trim(), form.transcriptUrl.trim(), form.outputUrl.trim(), form.notes.trim()],
        value: 0n,
      });
      setStatus(`Claim transaction sent: ${hash}. Waiting for ACCEPTED...`);
      addTx(hash, "create_claim");
      await client.waitForTransactionReceipt({ hash, status: "ACCEPTED", retries: 200 });
      setStatus("Claim accepted.");
      setForm(initialForm);
      await refreshClaimCount();
    } catch (error) {
      setStatus(error.shortMessage || error.message || "Claim submission failed");
    } finally {
      setBusy(false);
    }
  }

  async function verifyClaim() {
    if (!client) {
      setStatus("Connect MetaMask before verifying a claim.");
      return;
    }
    setBusy(true);
    try {
      setStatus(`Starting AI verification for claim #${claimId}...`);
      const hash = await client.writeContract({
        address: contractAddress,
        functionName: "verify_claim",
        args: [Number(claimId)],
        value: 0n,
      });
      setStatus(`Verification transaction sent: ${hash}. Waiting for ACCEPTED...`);
      addTx(hash, `verify_claim #${claimId}`);
      await client.waitForTransactionReceipt({ hash, status: "ACCEPTED", retries: 200 });
      setStatus("Verification accepted.");
      await loadClaim();
    } catch (error) {
      setStatus(error.shortMessage || error.message || "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadClaim() {
    if (!client) {
      setStatus("Connect MetaMask before reading a claim.");
      return;
    }
    setBusy(true);
    try {
      const result = await client.readContract({
        address: contractAddress,
        functionName: "get_claim",
        args: [Number(claimId)],
        jsonSafeReturn: true,
      });
      setClaim(buildClaimSummary(result));
      setStatus(`Loaded claim #${claimId}.`);
    } catch (error) {
      setStatus(error.shortMessage || error.message || "Could not load claim");
    } finally {
      setBusy(false);
    }
  }

  async function refreshClaimCount() {
    if (!client) return;
    const count = await client.readContract({
      address: contractAddress,
      functionName: "get_claim_count",
      args: [],
      jsonSafeReturn: true,
    });
    setClaimCount(count);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark">GD</div>
          <div>
            <p className="eyebrow">GenLayer StudioNet</p>
            <h1>Gendit</h1>
          </div>
        </div>
        <button className="secondary-button" onClick={connectWallet} disabled={busy}>
          {walletAddress ? shortAddress(walletAddress) : "Connect MetaMask"}
        </button>
      </header>

      <section className="overview">
        <div className="mission">
          <p className="eyebrow">AI work provenance desk</p>
          <h2>Audit agent work from claim to verdict.</h2>
          <p>
            Gendit records a task, transcript URL, output URL, and validator verdict so teams can
            review whether AI-assisted work was actually performed.
          </p>
        </div>

        <div className="status-console">
          <div className="console-top">
            <span>contract Gendit</span>
            <strong>{shortAddress(contractAddress)}</strong>
          </div>
          <pre>{`create_claim(task, transcript, output, notes)
verify_claim(id)
get_claim(id)
get_claim_count()

status: ${status}`}</pre>
        </div>
      </section>

      <section className="metric-row" aria-label="Network status">
        <div>
          <span>Network</span>
          <strong>StudioNet</strong>
        </div>
        <div>
          <span>Total claims</span>
          <strong>{claimCount === null ? "Not loaded" : formatClaimCount(claimCount)}</strong>
        </div>
        <div>
          <span>Wallet</span>
          <strong>{walletAddress ? shortAddress(walletAddress) : "Disconnected"}</strong>
        </div>
      </section>

      <section className="workspace">
        <form className="panel intake-panel" onSubmit={createClaim}>
          <div className="panel-heading">
            <p className="eyebrow">Create claim</p>
            <h3>Submit evidence</h3>
          </div>

          <div className="demo-bar">
            <span>Presets</span>
            {DEMO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="small-button"
                disabled={busy}
                onClick={() => {
                  setForm({
                    taskSpec: preset.taskSpec,
                    transcriptUrl: preset.transcriptUrl,
                    outputUrl: preset.outputUrl,
                    notes: preset.notes,
                  });
                  setFormErrors({});
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <Field label="Task spec" error={formErrors.taskSpec}>
            <textarea
              value={form.taskSpec}
              onChange={(event) => updateField("taskSpec", event.target.value)}
              placeholder="Describe the requested work and acceptance standard."
              rows={5}
            />
          </Field>
          <Field label="Transcript URL" error={formErrors.transcriptUrl}>
            <input
              value={form.transcriptUrl}
              onChange={(event) => updateField("transcriptUrl", event.target.value)}
              placeholder="https://.../transcript.txt"
            />
          </Field>
          <Field label="Output URL" error={formErrors.outputUrl}>
            <input
              value={form.outputUrl}
              onChange={(event) => updateField("outputUrl", event.target.value)}
              placeholder="https://.../deliverable.txt"
            />
          </Field>
          <Field label="Notes">
            <textarea
              value={form.notes}
              onChange={(event) => updateField("notes", event.target.value)}
              placeholder="Optional context for validators."
              rows={3}
            />
          </Field>
          <button className="primary-button" type="submit" disabled={busy}>Create claim</button>
        </form>

        <section className="panel review-panel">
          <div className="panel-heading">
            <p className="eyebrow">Inspect / verify</p>
            <h3>Claim console</h3>
          </div>

          <label className="field">
            <span>Claim ID</span>
            <input value={claimId} onChange={(event) => setClaimId(event.target.value)} type="number" min="0" />
          </label>

          <div className="actions">
            <button className="secondary-button" onClick={loadClaim} disabled={busy}>Load claim</button>
            <button className="primary-button" onClick={verifyClaim} disabled={busy}>Verify claim</button>
          </div>
          <button className="secondary-button wide" onClick={refreshClaimCount} disabled={busy || !client}>
            Refresh count
          </button>

          <div className="result-card">
            {claim ? (
              <dl>
                <Row label="Claim" value={`#${claim.claimId}`} />
                <Row label="Status" value={claim.status} />
                <Row label="Authentic" value={claim.authentic} />
                <Row label="Effort" value={claim.effortScore} />
                <Row label="Verdict" value={claim.verdict} />
                <Row label="Evidence" value={claim.evidenceSummary} />
                <Row label="Red flags" value={claim.redFlags} />
              </dl>
            ) : (
              <p className="muted">Load a claim to see its stored verdict, score, and validator summary.</p>
            )}
          </div>

          {txHistory.length > 0 && (
            <div className="tx-log">
              <p className="eyebrow">Transaction log</p>
              {txHistory.map((tx) => (
                <a
                  key={`${tx.hash}-${tx.time}`}
                  href={`https://explorer-studio.genlayer.com/transactions/${tx.hash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="tx-row"
                  title={tx.hash}
                >
                  <span>{tx.label}</span>
                  <strong>{tx.hash.slice(0, 10)}...{tx.hash.slice(-8)}</strong>
                  <small>{tx.time}</small>
                </a>
              ))}
            </div>
          )}
        </section>
      </section>

      <section className="panel settings-panel">
        <div>
          <p className="eyebrow">Advanced</p>
          <h3>Contract address</h3>
        </div>
        <input value={contractAddress} onChange={(event) => setContractAddress(event.target.value)} />
      </section>
    </main>
  );
}

function Field({ label, error, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error ? <em>{error}</em> : null}
    </label>
  );
}

function Row({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function shortAddress(address) {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
