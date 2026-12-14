import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Alert, Badge, Button, Card, Form, Modal, Nav, Spinner, Table } from "react-bootstrap";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "bootstrap/dist/css/bootstrap.min.css";
import SideBar from "../../shared/sidebar/sidebar";
import Header from "../../shared/header/header";
import {
  cancelReferral,
  extractReferralError,
  formatNgn,
  isServiceKeyConfigured,
  listReferrals,
  payoutReferrals,
} from "../referralApi";

function statusVariant(status) {
  const s = (status || "").toLowerCase();
  if (s === "confirmed") return "primary";
  if (s === "paid") return "success";
  if (s === "cancelled" || s === "canceled") return "danger";
  return "warning";
}

export default function ReferralPayouts() {
  const [showSidebar, setShowSidebar] = useState(false);
  const user = useSelector((store) => store.user);
  const adminActor = user?.id || user?.email || user?.username || "admin";

  const [tab, setTab] = useState("confirmed");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  // Payout modal
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [payoutRef, setPayoutRef] = useState("");
  const [payingOut, setPayingOut] = useState(false);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const loadReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listReferrals({ status: tab, limit: 100 });
      setItems(res.items || []);
      setSelectedIds([]);
    } catch (err) {
      toast.error(extractReferralError(err, "Failed to load referrals."));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((r) => r.id));
    }
  };

  const selectedTotal = useMemo(() => {
    const idSet = new Set(selectedIds);
    return items.reduce((sum, r) => {
      if (!idSet.has(r.id)) return sum;
      return sum + (Number(r.availableCommission) || Number(r.commissionAmount) || 0);
    }, 0);
  }, [items, selectedIds]);

  const handleOpenPayout = () => {
    if (selectedIds.length === 0) {
      toast.info("Select at least one confirmed referral to pay out.");
      return;
    }
    const now = new Date();
    const defaultRef = `TRF-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(Date.now()).slice(-4)}`;
    setPayoutRef(defaultRef);
    setShowPayoutModal(true);
  };

  const handleConfirmPayout = async (e) => {
    e.preventDefault();
    if (!payoutRef.trim()) {
      toast.error("Enter a bank transfer / payout reference.");
      return;
    }
    setPayingOut(true);
    try {
      const res = await payoutReferrals({
        referralIds: selectedIds,
        payoutReference: payoutRef.trim(),
        paidBy: String(adminActor),
      });
      toast.success(
        `Paid out ${res?.paidCount ?? selectedIds.length} referral(s) · ${formatNgn(
          res?.totalPaid ?? selectedTotal
        )}`
      );
      setShowPayoutModal(false);
      setSelectedIds([]);
      await loadReferrals();
    } catch (err) {
      toast.error(extractReferralError(err, "Payout failed."));
    } finally {
      setPayingOut(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      toast.error("Cancellation reason must be between 3 and 500 characters.");
      return;
    }
    setCancelling(true);
    try {
      await cancelReferral(cancelTarget.id, {
        reason: trimmed,
        cancelledBy: String(adminActor),
      });
      toast.success("Referral cancelled.");
      setCancelTarget(null);
      setCancelReason("");
      await loadReferrals();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not cancel referral."));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="d-flex flex-column min-vh-100">
      <ToastContainer position="top-right" autoClose={3500} />
      <div className="sticky-top">
        <Header toggleSidebar={() => setShowSidebar(!showSidebar)} />
      </div>
      <div className="d-flex gap-2 flex-grow-1">
        <div className={`d-lg-block ${showSidebar ? "d-block" : "d-none"}`}>
          <SideBar show={showSidebar} handleClose={() => setShowSidebar(false)} />
        </div>
        <section className="flex-grow-1 p-4" style={{ minWidth: 0 }}>
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
            <div>
              <h2 className="mb-1 fw-bold">Payout Requests & Histories</h2>
              <p className="text-muted mb-0">
                Select confirmed referrals to mark as paid out, or review payout history.
              </p>
            </div>
            <div className="d-flex gap-2">
              {tab === "confirmed" && selectedIds.length > 0 && (
                <Button variant="success" size="sm" onClick={handleOpenPayout}>
                  Pay Out Selected ({selectedIds.length} · {formatNgn(selectedTotal)})
                </Button>
              )}
              <Button variant="outline-primary" size="sm" onClick={loadReferrals} disabled={loading}>
                {loading ? "Refreshing..." : "Refresh"}
              </Button>
            </div>
          </div>

          {!isServiceKeyConfigured() && (
            <Alert variant="warning" className="mb-4">
              Set <code>VITE_REFERRAL_SERVICE_KEY</code> in <code>.env</code> to manage referral
              payouts.
            </Alert>
          )}

          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white pt-3 pb-0">
              <Nav variant="tabs" activeKey={tab} onSelect={(k) => k && setTab(k)}>
                <Nav.Item>
                  <Nav.Link eventKey="confirmed">Payable (Confirmed)</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="paid">Paid History</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="pending">Pending</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="cancelled">Cancelled</Nav.Link>
                </Nav.Item>
              </Nav>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center py-5">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Loading {tab} referrals...
                </div>
              ) : (
                <Table responsive hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      {tab === "confirmed" && (
                        <th style={{ width: 42 }}>
                          <Form.Check
                            type="checkbox"
                            checked={items.length > 0 && selectedIds.length === items.length}
                            onChange={toggleSelectAll}
                          />
                        </th>
                      )}
                      <th>Sale Ref</th>
                      <th>Agent</th>
                      <th>Channel</th>
                      <th>Order / Paid</th>
                      <th>Commission</th>
                      <th>Status / Payout Ref</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={tab === "confirmed" ? 8 : 7} className="text-center text-muted py-4">
                          No {tab} referrals found.
                        </td>
                      </tr>
                    ) : (
                      items.map((r) => {
                        const avail = Number(r.availableCommission) || 0;
                        const pend = Number(r.pendingCommission) || 0;
                        const canCancel = tab === "confirmed" || tab === "pending";
                        return (
                          <tr key={r.id}>
                            {tab === "confirmed" && (
                              <td>
                                <Form.Check
                                  type="checkbox"
                                  checked={selectedIds.includes(r.id)}
                                  onChange={() => toggleSelect(r.id)}
                                />
                              </td>
                            )}
                            <td>
                              <div className="fw-semibold">{r.saleReference || `#${r.id}`}</div>
                              <small className="text-muted">
                                {r.transactionDate
                                  ? new Date(r.transactionDate).toLocaleDateString()
                                  : ""}
                              </small>
                            </td>
                            <td>
                              <div className="fw-semibold">
                                {r.agent?.fullname || r.agentName || r.agentId || "—"}
                              </div>
                              <small className="text-muted font-monospace">
                                {r.referralCode || r.agent?.referralCode || ""}
                              </small>
                            </td>
                            <td>
                              <Badge bg={r.channel === "in_store" ? "secondary" : "info"}>
                                {r.channel === "in_store" ? "In-Store" : "Online"}
                              </Badge>
                            </td>
                            <td>
                              <div>{formatNgn(r.orderAmount)}</div>
                              <small className="text-muted">Paid: {formatNgn(r.amountPaid)}</small>
                            </td>
                            <td>
                              <div className="fw-bold text-success">{formatNgn(avail)}</div>
                              {pend > 0 && (
                                <small className="text-warning">+{formatNgn(pend)} pending</small>
                              )}
                            </td>
                            <td>
                              <Badge bg={statusVariant(r.status)} className="text-capitalize">
                                {r.status}
                              </Badge>
                              {r.payoutReference && (
                                <div className="small text-muted font-monospace mt-1">
                                  {r.payoutReference}
                                </div>
                              )}
                              {r.reason && (
                                <div className="small text-danger mt-1">{r.reason}</div>
                              )}
                            </td>
                            <td className="text-end">
                              {canCancel ? (
                                <Button
                                  size="sm"
                                  variant="outline-danger"
                                  onClick={() => {
                                    setCancelTarget(r);
                                    setCancelReason("");
                                  }}
                                >
                                  Cancel
                                </Button>
                              ) : (
                                <span className="text-muted small">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              )}
            </Card.Body>
          </Card>

          {/* Payout Confirmation Modal */}
          <Modal show={showPayoutModal} onHide={() => setShowPayoutModal(false)} centered>
            <Form onSubmit={handleConfirmPayout}>
              <Modal.Header closeButton>
                <Modal.Title>Confirm Referral Payout</Modal.Title>
              </Modal.Header>
              <Modal.Body>
                <p className="mb-3">
                  You are marking <strong>{selectedIds.length}</strong> confirmed referral(s) as{" "}
                  <strong>Paid</strong> for a total of{" "}
                  <strong className="text-success">{formatNgn(selectedTotal)}</strong>.
                </p>
                <Form.Group>
                  <Form.Label className="small fw-semibold">Bank Transfer / Payout Reference</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. TRF-2026-0001"
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    required
                  />
                </Form.Group>
              </Modal.Body>
              <Modal.Footer>
                <Button variant="light" onClick={() => setShowPayoutModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="success" disabled={payingOut}>
                  {payingOut ? "Processing..." : "Mark as Paid"}
                </Button>
              </Modal.Footer>
            </Form>
          </Modal>

          {/* Cancel Modal */}
          <Modal show={Boolean(cancelTarget)} onHide={() => setCancelTarget(null)} centered>
            <Modal.Header closeButton>
              <Modal.Title>Cancel Referral Earning</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="small text-muted">
                Cancelling referral{" "}
                <strong>{cancelTarget?.saleReference || `#${cancelTarget?.id}`}</strong>. A reason
                is required (3–500 characters).
              </p>
              <Form.Group>
                <Form.Label className="small fw-semibold">Reason</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  placeholder="e.g. Customer returned the goods"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="light" onClick={() => setCancelTarget(null)}>
                Close
              </Button>
              <Button variant="danger" disabled={cancelling} onClick={handleConfirmCancel}>
                {cancelling ? "Cancelling..." : "Confirm Cancel"}
              </Button>
            </Modal.Footer>
          </Modal>
        </section>
      </div>
    </section>
  );
}
