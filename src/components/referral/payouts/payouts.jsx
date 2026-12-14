import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Form, Modal, Nav, Spinner, Table } from "react-bootstrap";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "bootstrap/dist/css/bootstrap.min.css";
import SideBar from "../../shared/sidebar/sidebar";
import Header from "../../shared/header/header";
import styles from "../referral.module.scss";
import {
  approveWithdrawal,
  declineWithdrawal,
  extractReferralError,
  formatNgn,
  listWithdrawals,
  markWithdrawalPaid,
} from "../referralApi";

function statusVariant(status) {
  const s = (status || "").toLowerCase();
  if (s === "approved") return "primary";
  if (s === "paid") return "success";
  if (s === "declined" || s === "rejected") return "danger";
  return "warning";
}

export default function ReferralPayouts() {
  const [showSidebar, setShowSidebar] = useState(false);
  const [tab, setTab] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);

  // Mark paid modal
  const [payTarget, setPayTarget] = useState(null);
  const [payoutRef, setPayoutRef] = useState("");
  const [payingOut, setPayingOut] = useState(false);

  // Decline modal
  const [declineTarget, setDeclineTarget] = useState(null);
  const [declineReason, setDeclineReason] = useState("");
  const [declining, setDeclining] = useState(false);

  const loadWithdrawals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listWithdrawals({ status: tab, limit: 100 });
      setItems(res.items || []);
    } catch (err) {
      toast.error(extractReferralError(err, "Failed to load withdrawal requests."));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadWithdrawals();
  }, [loadWithdrawals]);

  const handleApprove = async (w) => {
    setBusyId(w.id);
    try {
      await approveWithdrawal(w.id);
      toast.success(`Withdrawal #${w.reference || w.id} approved.`);
      await loadWithdrawals();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not approve withdrawal."));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPay = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPayingOut(true);
    try {
      await markWithdrawalPaid(payTarget.id, { payoutReference: payoutRef.trim() });
      toast.success(`Withdrawal #${payTarget.reference || payTarget.id} marked as paid.`);
      setPayTarget(null);
      setPayoutRef("");
      await loadWithdrawals();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not mark withdrawal as paid."));
    } finally {
      setPayingOut(false);
    }
  };

  const handleConfirmDecline = async (e) => {
    e.preventDefault();
    if (!declineTarget) return;
    const trimmed = declineReason.trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      toast.error("Decline reason must be between 3 and 500 characters.");
      return;
    }
    setDeclining(true);
    try {
      await declineWithdrawal(declineTarget.id, { reason: trimmed });
      toast.success(`Withdrawal #${declineTarget.reference || declineTarget.id} declined.`);
      setDeclineTarget(null);
      setDeclineReason("");
      await loadWithdrawals();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not decline withdrawal."));
    } finally {
      setDeclining(false);
    }
  };

  return (
    <section className={styles.body}>
      <ToastContainer position="top-right" autoClose={3500} />
      <div className="sticky-top">
        <Header toggleSidebar={() => setShowSidebar(!showSidebar)} />
      </div>
      <div className={styles.layoutRow}>
        <div className={styles.sidebar}>
          <SideBar show={showSidebar} handleClose={() => setShowSidebar(false)} />
        </div>
        <section className={styles.content}>
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
            <div>
              <h2 className="mb-1 fw-bold">Withdrawal Requests &amp; Payouts</h2>
              <p className="text-muted mb-0">
                Review agent withdrawal requests, approve or decline pending requests, and mark approved payouts as paid.
              </p>
            </div>
            <Button variant="outline-primary" size="sm" onClick={loadWithdrawals} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>

          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white pt-3 pb-0">
              <Nav variant="tabs" activeKey={tab} onSelect={(k) => k && setTab(k)}>
                <Nav.Item>
                  <Nav.Link eventKey="pending">Pending</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="approved">Approved (Ready to Pay)</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="paid">Paid History</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="declined">Declined</Nav.Link>
                </Nav.Item>
              </Nav>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center py-5 text-muted">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Loading {tab} withdrawals...
                </div>
              ) : (
                <div className="table-responsive">
                  <Table hover className="mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Reference</th>
                        <th>Agent</th>
                        <th>Bank Details</th>
                        <th className="text-end">Amount</th>
                        <th className="text-end">Fee</th>
                        <th className="text-end">Net Transfer</th>
                        <th>Due / Paid Date</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-5 text-muted">
                            No {tab} withdrawal requests found.
                          </td>
                        </tr>
                      ) : (
                        items.map((w) => {
                          const bank = w.bankDetails || w;
                          const dateStr = w.paidAt || w.paymentDueDate || w.createdAt;
                          return (
                            <tr key={w.id || w.reference}>
                              <td className="font-monospace small fw-semibold">
                                {w.reference || `#${w.id}`}
                                {w.payoutReference && (
                                  <div className="text-muted" style={{ fontSize: 11 }}>
                                    Ref: {w.payoutReference}
                                  </div>
                                )}
                              </td>
                              <td>
                                <div className="fw-semibold">
                                  {w.agent?.fullname || w.agentName || w.agentId || "—"}
                                </div>
                                <div className="small text-muted">
                                  {w.agent?.email || w.agentId || ""}
                                </div>
                              </td>
                              <td className="small">
                                <div className="fw-semibold">{bank.bankName || "—"}</div>
                                <div className="text-muted">
                                  {bank.accountNumber || ""}{" "}
                                  {bank.accountName ? `· ${bank.accountName}` : ""}
                                </div>
                              </td>
                              <td className="text-end">{formatNgn(w.amount)}</td>
                              <td className="text-end text-muted">{formatNgn(w.fee)}</td>
                              <td className="text-end fw-bold text-success">
                                {formatNgn(w.netAmount ?? w.amount)}
                              </td>
                              <td className="small text-muted">
                                {dateStr ? new Date(dateStr).toLocaleDateString() : "—"}
                              </td>
                              <td>
                                <Badge bg={statusVariant(w.status)} className="text-capitalize">
                                  {w.status || tab}
                                </Badge>
                                {w.declineReason && (
                                  <div className="small text-danger mt-1">{w.declineReason}</div>
                                )}
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex gap-2">
                                  {tab === "pending" && (
                                    <Button
                                      size="sm"
                                      variant="outline-primary"
                                      disabled={busyId === w.id}
                                      onClick={() => handleApprove(w)}
                                    >
                                      {busyId === w.id ? "Approving..." : "Approve"}
                                    </Button>
                                  )}
                                  {tab === "approved" && (
                                    <Button
                                      size="sm"
                                      variant="success"
                                      onClick={() => {
                                        setPayTarget(w);
                                        setPayoutRef("");
                                      }}
                                    >
                                      Mark Paid
                                    </Button>
                                  )}
                                  {(tab === "pending" || tab === "approved") && (
                                    <Button
                                      size="sm"
                                      variant="outline-danger"
                                      onClick={() => {
                                        setDeclineTarget(w);
                                        setDeclineReason("");
                                      }}
                                    >
                                      Decline
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        </section>
      </div>

      {/* Mark Paid Modal */}
      <Modal show={Boolean(payTarget)} onHide={() => !payingOut && setPayTarget(null)} centered>
        <Form onSubmit={handleConfirmPay}>
          <Modal.Header closeButton>
            <Modal.Title>Mark Withdrawal as Paid</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {payTarget && (
              <>
                <p className="mb-3">
                  Confirm that <strong>{formatNgn(payTarget.netAmount ?? payTarget.amount)}</strong>{" "}
                  has been transferred to{" "}
                  <strong>{payTarget.agent?.fullname || payTarget.agentId}</strong>.
                </p>
                <Form.Group>
                  <Form.Label>Bank Transfer / Payout Reference (optional)</Form.Label>
                  <Form.Control
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    placeholder="e.g. TRF-20261218-0001"
                  />
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setPayTarget(null)} disabled={payingOut}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={payingOut}>
              {payingOut ? "Saving..." : "Confirm Paid"}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Decline Modal */}
      <Modal show={Boolean(declineTarget)} onHide={() => !declining && setDeclineTarget(null)} centered>
        <Form onSubmit={handleConfirmDecline}>
          <Modal.Header closeButton>
            <Modal.Title>Decline Withdrawal Request</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {declineTarget && (
              <>
                <p className="mb-3">
                  Declining withdrawal{" "}
                  <strong>{declineTarget.reference || `#${declineTarget.id}`}</strong> (
                  {formatNgn(declineTarget.amount)}). This reason will be shown to the agent.
                </p>
                <Form.Group>
                  <Form.Label>Reason (3–500 characters)</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    placeholder="e.g. Bank details could not be verified"
                    required
                  />
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setDeclineTarget(null)} disabled={declining}>
              Close
            </Button>
            <Button type="submit" variant="danger" disabled={declining}>
              {declining ? "Declining..." : "Decline Request"}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </section>
  );
}
