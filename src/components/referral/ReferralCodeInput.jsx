import React, { useState } from "react";
import { Form, InputGroup, Button } from "react-bootstrap";
import { validateReferralCode } from "./referralApi";

export default function ReferralCodeInput({ value, onChange, className = "mb-3" }) {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState(null); // { valid, message }

  const handleValidate = async () => {
    const code = (value || "").trim().toUpperCase();
    if (!code) {
      setStatus(null);
      return;
    }
    setChecking(true);
    try {
      const res = await validateReferralCode(code);
      if (res?.valid) {
        if (res.referralCode && res.referralCode !== value) {
          onChange(res.referralCode);
        }
        setStatus({
          valid: true,
          message: res.agentName
            ? `Valid code — Agent: ${res.agentName}`
            : `Valid referral code (${res.referralCode || code})`,
        });
      } else {
        setStatus({
          valid: false,
          message: "Code not recognized — sale can still proceed normally.",
        });
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <Form.Group className={className}>
      <Form.Label className="small fw-semibold">Referral Code (Optional)</Form.Label>
      <InputGroup size="sm">
        <Form.Control
          type="text"
          placeholder="e.g. FEND-HFF-9212"
          value={value}
          onChange={(e) => {
            onChange(e.target.value.toUpperCase());
            if (status) setStatus(null);
          }}
          onBlur={() => {
            if ((value || "").trim() && !status) {
              handleValidate();
            }
          }}
        />
        <Button
          variant="outline-secondary"
          type="button"
          disabled={checking || !(value || "").trim()}
          onClick={handleValidate}
        >
          {checking ? "Checking..." : "Verify"}
        </Button>
      </InputGroup>
      {status && (
        <Form.Text className={status.valid ? "text-success fw-semibold" : "text-warning"}>
          {status.message}
        </Form.Text>
      )}
    </Form.Group>
  );
}
