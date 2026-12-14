import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "bootstrap/dist/css/bootstrap.min.css";
import SideBar from "../../shared/sidebar/sidebar";
import Header from "../../shared/header/header";
import styles from "../referral.module.scss";
import {
  addCommissionSetting,
  cancelReferral,
  deleteCommissionSetting,
  extractReferralError,
  formatNgn,
  getCommissionSettings,
  listReferrals,
  retryUnsentReferrals,
  updateCommissionSetting,
} from "../referralApi";

function statusVariant(status) {
  const s = (status || "").toLowerCase();
  if (s === "confirmed") return "primary";
  if (s === "paid") return "success";
  if (s === "cancelled" || s === "canceled") return "danger";
  return "warning";
}

function ordinal(n) {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

export default function ReferralDashboard() {
  const [showSidebar, setShowSidebar] = useState(false);
  const user = useSelector((store) => store.user);
  const adminActor = user?.id || user?.email || user?.username || "admin";

  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [referrals, setReferrals] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Commission settings state
  const [commissionRows, setCommissionRows] = useState([]);
  const [canAddCommission, setCanAddCommission] = useState(true);
  const [nextPurchase, setNextPurchase] = useState(null);
  const [newRate, setNewRate] = useState("");
  const [newIsSubsequent, setNewIsSubsequent] = useState(false);
  const [savingRate, setSavingRate] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingRate, setEditingRate] = useState("");

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [refRes, commRes] = await Promise.allSettled([
        listReferrals({ limit: 100 }),
        getCommissionSettings(),
      ]);

      if (refRes.status === "fulfilled") {
        setReferrals(refRes.value?.items || []);
      } else {
        toast.error(extractReferralError(refRes.reason, "Failed to load referrals."));
      }
      if (commRes.status === "fulfilled") {
        setCommissionRows(commRes.value?.rows || []);
        setCanAddCommission(Boolean(commRes.value?.canAdd));
        setNextPurchase(commRes.value?.nextPurchase ?? null);
      } else {
        toast.error(extractReferralError(commRes.reason, "Failed to load commission settings."));
      }
    } catch (err) {
      toast.error(extractReferralError(err, "Failed to load referral overview."));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRetryUnsent = async () => {
    setRetrying(true);
    try {
      await retryUnsentReferrals();
      toast.success("Retried unsent referrals.");
      await loadAll();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not retry unsent referrals."));
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const metrics = useMemo(() => {
    let totalOrderValue = 0;
    let pendingCommission = 0;
    let confirmedCommission = 0;
    let paidCommission = 0;
    let pendingCount = 0;
    let confirmedCount = 0;
    let paidCount = 0;

    for (const r of referrals) {
      const s = (r.status || "").toLowerCase();
      const orderAmt = Number(r.orderAmount) || 0;
      const avail = Number(r.availableCommission) || 0;
      const pend = Number(r.pendingCommission) || 0;
      const comm = avail + pend || Number(r.commissionAmount) || 0;

      if (s !== "cancelled") totalOrderValue += orderAmt;
      if (s === "pending") {
        pendingCount += 1;
        pendingCommission += comm;
      } else if (s === "confirmed") {
        confirmedCount += 1;
        confirmedCommission += avail || comm;
      } else if (s === "paid") {
        paidCount += 1;
        paidCommission += avail || comm;
      }
    }

    const uniqueAgentIds = new Set();
    let verifiedCount = 0;
    for (const r of referrals) {
      const key = r.agentId || r.agent?.agentId || r.agent?.id || r.referralCode;
      if (key && !uniqueAgentIds.has(key)) {
        uniqueAgentIds.add(key);
        if (r.agent?.isVerified !== false) verifiedCount += 1;
      }
    }

    return {
      totalAgents: uniqueAgentIds.size,
      verifiedAgents: verifiedCount,
      totalReferrals: referrals.length,
      totalOrderValue,
      pendingCommission,
      confirmedCommission,
      paidCommission,
      pendingCount,
      confirmedCount,
      paidCount,
    };
  }, [referrals]);

  const filteredReferrals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referrals.filter((r) => {
      const s = (r.status || "").toLowerCase();
      if (statusFilter !== "all" && s !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        r.saleReference,
        r.referralCode,
        r.agentId,
        r.agent?.fullname,
        r.agentName,
        r.customerName,
        r.customer?.name,
        r.payoutReference,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [referrals, statusFilter, search]);

  const handleAddCommission = async (e) => {
    e.preventDefault();
    const rateNum = Number(newRate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      toast.error("Enter a valid percentage between 0 and 100.");
      return;
    }
    setSavingRate(true);
    try {
      await addCommissionSetting({
        rate: rateNum,
        isSubsequent: newIsSubsequent,
        updatedBy: String(adminActor),
      });
      toast.success("Commission tier added.");
      setNewRate("");
      setNewIsSubsequent(false);
      await loadAll();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not add commission tier."));
    } finally {
      setSavingRate(false);
    }
  };

  const handleUpdateCommission = async (id) => {
    const rateNum = Number(editingRate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      toast.error("Enter a valid percentage between 0 and 100.");
      return;
    }
    setSavingRate(true);
    try {
      await updateCommissionSetting(id, {
        rate: rateNum,
        updatedBy: String(adminActor),
      });
      toast.success("Commission rate updated.");
      setEditingId(null);
      setEditingRate("");
      await loadAll();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not update commission rate."));
    } finally {
      setSavingRate(false);
    }
  };

  const handleDeleteLastCommission = async (id) => {
    setSavingRate(true);
    try {
      await deleteCommissionSetting(id);
      toast.success("Last commission tier removed.");
      await loadAll();
    } catch (err) {
      toast.error(extractReferralError(err, "Only the last commission tier can be removed."));
    } finally {
      setSavingRate(false);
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
      toast.success(`Referral ${cancelTarget.saleReference || cancelTarget.id} cancelled.`);
      setCancelTarget(null);
      setCancelReason("");
      await loadAll();
    } catch (err) {
      toast.error(extractReferralError(err, "Could not cancel referral."));
    } finally {
      setCancelling(false);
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
              <h2 className="mb-1 fw-bold">Referral Overview</h2>
              <p className="text-muted mb-0">
                Monitor agents, referred orders, commission liabilities, and commission rate tiers.
              </p>
            </div>
            <div className="d-flex gap-2">
              <Button variant="outline-secondary" size="sm" onClick={handleRetryUnsent} disabled={retrying || loading}>
                {retrying ? "Retrying..." : "Retry Unsent"}
              </Button>
              <Button variant="outline-primary" size="sm" onClick={loadAll} disabled={loading}>
                {loading ? "Refreshing..." : "Refresh Data"}
              </Button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <Row className="g-3 mb-4">
            <Col xs={12} sm={6} xl={3}>
              <Card className="h-100 shadow-sm border-0">
                <Card.Body>
                  <div className="text-muted small text-uppercase fw-semibold">Registered Agents</div>
                  <div className="fs-3 fw-bold mt-1">{metrics.totalAgents}</div>
                  <div className="small text-success mt-1">
                    {metrics.verifiedAgents} verified · {metrics.totalAgents - metrics.verifiedAgents} unverified
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col xs={12} sm={6} xl={3}>
              <Card className="h-100 shadow-sm border-0">
                <Card.Body>
                  <div className="text-muted small text-uppercase fw-semibold">Confirmed (Payable)</div>
                  <div className="fs-3 fw-bold text-primary mt-1">
                    {formatNgn(metrics.confirmedCommission)}
                  </div>
                  <div className="small text-muted mt-1">{metrics.confirmedCount} referrals ready for payout</div>
                </Card.Body>
              </Card>
            </Col>
            <Col xs={12} sm={6} xl={3}>
              <Card className="h-100 shadow-sm border-0">
                <Card.Body>
                  <div className="text-muted small text-uppercase fw-semibold">Pending Commission</div>
                  <div className="fs-3 fw-bold text-warning mt-1">
                    {formatNgn(metrics.pendingCommission)}
                  </div>
                  <div className="small text-muted mt-1">{metrics.pendingCount} awaiting full payment</div>
                </Card.Body>
              </Card>
            </Col>
            <Col xs={12} sm={6} xl={3}>
              <Card className="h-100 shadow-sm border-0">
                <Card.Body>
                  <div className="text-muted small text-uppercase fw-semibold">Total Paid Out</div>
                  <div className="fs-3 fw-bold text-success mt-1">
                    {formatNgn(metrics.paidCommission)}
                  </div>
                  <div className="small text-muted mt-1">
                    {metrics.paidCount} paid · Order volume {formatNgn(metrics.totalOrderValue)}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Commission Settings Manager */}
          <Card className="shadow-sm border-0 mb-4">
            <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center py-3">
              <div>
                <h5 className="mb-0 fw-bold">Commission Rate Settings</h5>
                <small className="text-muted">
                  Rates apply per customer purchase number. Past referrals keep their original rate.
                </small>
              </div>
              {nextPurchase && canAddCommission && (
                <Badge bg="info">Next tier: {ordinal(nextPurchase)} purchase</Badge>
              )}
              {!canAddCommission && (
                <Badge bg="secondary">Subsequent tier active — remove last row to add more</Badge>
              )}
            </Card.Header>
            <Card.Body>
              <Row className="g-4">
                <Col lg={7}>
                  <Table responsive hover size="sm" className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Purchase #</th>
                        <th>Rate (%)</th>
                        <th>Scope</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {commissionRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center text-muted py-3">
                            {loading ? "Loading commission rates..." : "No commission tiers configured yet."}
                          </td>
                        </tr>
                      ) : (
                        commissionRows.map((row, idx) => {
                          const isLast = idx === commissionRows.length - 1;
                          const purchaseNum = row.purchaseNumber ?? row.id;
                          return (
                            <tr key={row.id}>
                              <td className="fw-semibold">
                                {row.isSubsequent
                                  ? `${ordinal(purchaseNum)}+ purchase`
                                  : `${ordinal(purchaseNum)} purchase`}
                              </td>
                              <td>
                                {editingId === row.id ? (
                                  <div className="d-flex gap-2 align-items-center">
                                    <Form.Control
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      max="100"
                                      size="sm"
                                      style={{ maxWidth: 90 }}
                                      value={editingRate}
                                      onChange={(e) => setEditingRate(e.target.value)}
                                    />
                                    <Button
                                      size="sm"
                                      variant="success"
                                      disabled={savingRate}
                                      onClick={() => handleUpdateCommission(row.id)}
                                    >
                                      Save
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="light"
                                      onClick={() => setEditingId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="fw-bold">{Number(row.rate)}%</span>
                                )}
                              </td>
                              <td>
                                {row.isSubsequent ? (
                                  <Badge bg="dark">Subsequent (all future)</Badge>
                                ) : (
                                  <Badge bg="light" text="dark">Exact purchase</Badge>
                                )}
                              </td>
                              <td className="text-end">
                                {editingId !== row.id && (
                                  <div className="d-inline-flex gap-2">
                                    <Button
                                      size="sm"
                                      variant="outline-secondary"
                                      onClick={() => {
                                        setEditingId(row.id);
                                        setEditingRate(String(row.rate));
                                      }}
                                    >
                                      Edit
                                    </Button>
                                    {isLast && (
                                      <Button
                                        size="sm"
                                        variant="outline-danger"
                                        disabled={savingRate}
                                        onClick={() => handleDeleteLastCommission(row.id)}
                                      >
                                        Remove
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Col>
                <Col lg={5}>
                  <Form onSubmit={handleAddCommission} className="p-3 bg-light rounded">
                    <h6 className="fw-bold mb-3">Add Next Commission Tier</h6>
                    <Form.Group className="mb-3">
                      <Form.Label className="small fw-semibold">Commission Rate (%)</Form.Label>
                      <Form.Control
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        placeholder="e.g. 5"
                        value={newRate}
                        onChange={(e) => setNewRate(e.target.value)}
                        disabled={!canAddCommission || savingRate}
                        required
                      />
                    </Form.Group>
                    <Form.Group className="mb-3">
                      <Form.Check
                        type="checkbox"
                        id="subsequent-check"
                        label="Set as subsequent rate (applies to this purchase and all after)"
                        checked={newIsSubsequent}
                        onChange={(e) => setNewIsSubsequent(e.target.checked)}
                        disabled={!canAddCommission || savingRate}
                      />
                    </Form.Group>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!canAddCommission || savingRate || !isServiceKeyConfigured()}
                    >
                      {savingRate ? "Saving..." : "Add Commission Tier"}
                    </Button>
                  </Form>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* All Referrals Table */}
          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <h5 className="mb-0 fw-bold">All Referral Activity ({filteredReferrals.length})</h5>
              <div className="d-flex flex-wrap gap-2">
                <Form.Control
                  size="sm"
                  placeholder="Search ref, code, agent, customer..."
                  style={{ width: 240 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Form.Select
                  size="sm"
                  style={{ width: 150 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="paid">Paid</option>
                  <option value="cancelled">Cancelled</option>
                </Form.Select>
              </div>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center py-5">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Loading referrals...
                </div>
              ) : (
                <Table responsive hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Sale Ref</th>
                      <th>Agent / Code</th>
                      <th>Channel</th>
                      <th>Order / Paid</th>
                      <th>Rate</th>
                      <th>Commission</th>
                      <th>Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReferrals.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center text-muted py-4">
                          No referral transactions match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredReferrals.map((r) => {
                        const s = (r.status || "").toLowerCase();
                        const canCancel = s === "pending" || s === "confirmed";
                        const avail = Number(r.availableCommission) || 0;
                        const pend = Number(r.pendingCommission) || 0;
                        return (
                          <tr key={r.id}>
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
                              <small className="text-muted">
                                Paid: {formatNgn(r.amountPaid)}
                              </small>
                            </td>
                            <td>
                              {Number(r.rate ?? r.commissionRate ?? 0)}%
                              {r.purchaseNumber ? (
                                <div className="small text-muted">#{r.purchaseNumber}</div>
                              ) : null}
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
                                <div className="small text-muted">{r.payoutReference}</div>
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

          {/* Cancel Referral Modal */}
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
