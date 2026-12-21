import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Form, Modal, Spinner, Table } from "react-bootstrap";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "bootstrap/dist/css/bootstrap.min.css";
import SideBar from "../../shared/sidebar/sidebar";
import Header from "../../shared/header/header";
import styles from "../referral.module.scss";
import {
  extractReferralError,
  formatNgn,
  listReferrals,
  listWithdrawals,
} from "../referralApi";

function statusVariant(status) {
  const s = (status || "").toLowerCase();
  if (s === "confirmed") return "primary";
  if (s === "paid") return "success";
  if (s === "cancelled" || s === "canceled") return "danger";
  return "warning";
}

export default function ReferralAgents() {
  const [showSidebar, setShowSidebar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [referrals, setReferrals] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [selectedAgent, setSelectedAgent] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [refRes, wdrRes] = await Promise.allSettled([
        listReferrals({ limit: 100 }),
        listWithdrawals({ limit: 100 }),
      ]);
      if (refRes.status === "fulfilled") {
        setReferrals(refRes.value?.items || []);
      } else {
        toast.error(extractReferralError(refRes.reason, "Failed to load referrals."));
      }
      if (wdrRes.status === "fulfilled") {
        setWithdrawals(wdrRes.value?.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedAgents = useMemo(() => {
    const map = new Map();

    const ensureAgent = (key, rawAgent, fallbackCode, fallbackId, fallbackName) => {
      if (!map.has(key)) {
        map.set(key, {
          id: rawAgent?.id || key,
          agentId: rawAgent?.agentId || fallbackId || key,
          fullname: rawAgent?.fullname || rawAgent?.name || fallbackName || "Unknown Agent",
          email: rawAgent?.email || "",
          phoneNumber: rawAgent?.phoneNumber || rawAgent?.phone || "",
          isVerified: rawAgent?.isVerified ?? true,
          referralCode: rawAgent?.referralCode || fallbackCode || "—",
          agentPublicId: rawAgent?.agentId || fallbackId || `#${rawAgent?.id || key}`,
          referrals: [],
          referralCount: 0,
          confirmed: 0,
          pending: 0,
          paid: 0,
          orderVolume: 0,
        });
      } else {
        const existing = map.get(key);
        if (existing.fullname === "Unknown Agent" && (rawAgent?.fullname || rawAgent?.name || fallbackName)) {
          existing.fullname = rawAgent?.fullname || rawAgent?.name || fallbackName;
        }
        if (!existing.email && rawAgent?.email) existing.email = rawAgent.email;
        if (!existing.phoneNumber && (rawAgent?.phoneNumber || rawAgent?.phone)) {
          existing.phoneNumber = rawAgent?.phoneNumber || rawAgent?.phone;
        }
      }
      return map.get(key);
    };

    for (const r of referrals) {
      const key =
        r.agentId ||
        r.agent?.agentId ||
        (r.agent?.id ? `id:${r.agent.id}` : null) ||
        r.agent?.email?.toLowerCase() ||
        r.referralCode ||
        `ref:${r.id}`;
      const entry = ensureAgent(key, r.agent, r.referralCode, r.agentId, r.agentName);
      entry.referrals.push(r);
      entry.referralCount += 1;

      const s = (r.status || "").toLowerCase();
      const avail = Number(r.availableCommission) || 0;
      const pend = Number(r.pendingCommission) || 0;
      const comm = avail + pend || Number(r.commissionAmount) || 0;
      if (s !== "cancelled" && s !== "canceled") {
        entry.orderVolume += Number(r.orderAmount) || 0;
      }
      if (s === "confirmed") entry.confirmed += avail || comm;
      else if (s === "pending") entry.pending += comm;
      else if (s === "paid") entry.paid += avail || comm;
    }

    for (const w of withdrawals) {
      const key =
        w.agentId ||
        w.agent?.agentId ||
        (w.agent?.id ? `id:${w.agent.id}` : null) ||
        w.agent?.email?.toLowerCase();
      if (key) {
        ensureAgent(key, w.agent, w.agent?.referralCode, w.agentId, w.agentName);
      }
    }

    return Array.from(map.values());
  }, [referrals, withdrawals]);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedAgents.filter((a) => {
      if (verifiedFilter === "verified" && !a.isVerified) return false;
      if (verifiedFilter === "unverified" && a.isVerified) return false;
      if (!q) return true;
      const hay = [a.fullname, a.email, a.phoneNumber, a.referralCode, a.agentPublicId]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [enrichedAgents, search, verifiedFilter]);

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
              <h2 className="mb-1 fw-bold">All Referral Agents</h2>
              <p className="text-muted mb-0">
                View all registered referral agents, verification status, sales volume, and commissions.
              </p>
            </div>
            <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>

          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <h5 className="mb-0 fw-bold">Agents ({filteredAgents.length})</h5>
              <div className="d-flex flex-wrap gap-2">
                <Form.Control
                  size="sm"
                  placeholder="Search name, email, phone, code..."
                  style={{ width: 250 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Form.Select
                  size="sm"
                  style={{ width: 150 }}
                  value={verifiedFilter}
                  onChange={(e) => setVerifiedFilter(e.target.value)}
                >
                  <option value="all">All Status</option>
                  <option value="verified">Verified</option>
                  <option value="unverified">Unverified</option>
                </Form.Select>
              </div>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center py-5">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Loading agents...
                </div>
              ) : (
                <Table responsive hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Agent</th>
                      <th>Contact</th>
                      <th>Status</th>
                      <th>Code</th>
                      <th>Referrals</th>
                      <th>Confirmed (Payable)</th>
                      <th>Pending</th>
                      <th>Paid Out</th>
                      <th className="text-end">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAgents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center text-muted py-4">
                          No agents found.
                        </td>
                      </tr>
                    ) : (
                      filteredAgents.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <div className="fw-semibold">{a.fullname}</div>
                            <small className="text-muted font-monospace">{a.agentPublicId}</small>
                          </td>
                          <td>
                            <div>{a.email}</div>
                            <small className="text-muted">{a.phoneNumber}</small>
                          </td>
                          <td>
                            <Badge bg={a.isVerified ? "success" : "secondary"}>
                              {a.isVerified ? "Verified" : "Unverified"}
                            </Badge>
                          </td>
                          <td className="font-monospace">{a.referralCode}</td>
                          <td className="fw-semibold">{a.referralCount}</td>
                          <td className="fw-semibold text-primary">{formatNgn(a.confirmed)}</td>
                          <td className="text-warning fw-semibold">{formatNgn(a.pending)}</td>
                          <td className="text-success fw-semibold">{formatNgn(a.paid)}</td>
                          <td className="text-end">
                            <Button
                              size="sm"
                              variant="outline-secondary"
                              onClick={() => setSelectedAgent(a)}
                            >
                              View ({a.referralCount})
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              )}
            </Card.Body>
          </Card>

          {/* Agent Referrals Detail Modal */}
          <Modal
            show={Boolean(selectedAgent)}
            onHide={() => setSelectedAgent(null)}
            size="lg"
            centered
          >
            <Modal.Header closeButton>
              <Modal.Title>
                {selectedAgent?.fullname} — Referrals ({selectedAgent?.referralCount || 0})
              </Modal.Title>
            </Modal.Header>
            <Modal.Body>
              {selectedAgent && (
                <>
                  <div className="d-flex flex-wrap gap-4 mb-3 pb-3 border-bottom small">
                    <div>
                      <span className="text-muted">Email:</span>{" "}
                      <strong>{selectedAgent.email}</strong>
                    </div>
                    <div>
                      <span className="text-muted">Phone:</span>{" "}
                      <strong>{selectedAgent.phoneNumber}</strong>
                    </div>
                    <div>
                      <span className="text-muted">Code:</span>{" "}
                      <strong className="font-monospace">{selectedAgent.referralCode}</strong>
                    </div>
                    <div>
                      <span className="text-muted">Order Volume:</span>{" "}
                      <strong>{formatNgn(selectedAgent.orderVolume)}</strong>
                    </div>
                  </div>
                  {selectedAgent.referrals.length === 0 ? (
                    <p className="text-muted text-center py-4 mb-0">
                      No referrals recorded for this agent yet.
                    </p>
                  ) : (
                    <Table responsive size="sm" className="align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Sale Ref</th>
                          <th>Channel</th>
                          <th>Order</th>
                          <th>Paid</th>
                          <th>Rate</th>
                          <th>Commission</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedAgent.referrals.map((r) => (
                          <tr key={r.id}>
                            <td className="fw-semibold">{r.saleReference || `#${r.id}`}</td>
                            <td>{r.channel === "in_store" ? "In-Store" : "Online"}</td>
                            <td>{formatNgn(r.orderAmount)}</td>
                            <td>{formatNgn(r.amountPaid)}</td>
                            <td>{Number(r.rate ?? r.commissionRate ?? 0)}%</td>
                            <td className="fw-semibold">
                              {formatNgn(
                                (Number(r.availableCommission) || 0) +
                                  (Number(r.pendingCommission) || 0)
                              )}
                            </td>
                            <td>
                              <Badge bg={statusVariant(r.status)} className="text-capitalize">
                                {r.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setSelectedAgent(null)}>
                Close
              </Button>
            </Modal.Footer>
          </Modal>
        </section>
      </div>
    </section>
  );
}
