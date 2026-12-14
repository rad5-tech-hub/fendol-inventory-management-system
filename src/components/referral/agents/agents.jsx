import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, Form, Modal, Spinner, Table } from "react-bootstrap";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "bootstrap/dist/css/bootstrap.min.css";
import SideBar from "../../shared/sidebar/sidebar";
import Header from "../../shared/header/header";
import {
  extractReferralError,
  formatNgn,
  isServiceKeyConfigured,
  listAgents,
  listReferrals,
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
  const [agents, setAgents] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [selectedAgent, setSelectedAgent] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [agentsRes, refRes] = await Promise.allSettled([
        listAgents(),
        listReferrals({ limit: 100 }),
      ]);
      if (agentsRes.status === "fulfilled") {
        setAgents(agentsRes.value || []);
      } else {
        toast.error(extractReferralError(agentsRes.reason, "Failed to load agents."));
      }
      if (refRes.status === "fulfilled") {
        setReferrals(refRes.value?.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedAgents = useMemo(() => {
    return agents.map((agent) => {
      const agentRefs = referrals.filter((r) => {
        if (agent.agentId && r.agentId === agent.agentId) return true;
        if (r.agent?.id && agent.id && r.agent.id === agent.id) return true;
        if (r.agent?.email && agent.email && r.agent.email.toLowerCase() === agent.email.toLowerCase()) return true;
        return false;
      });

      let confirmed = 0;
      let pending = 0;
      let paid = 0;
      let orderVolume = 0;

      for (const r of agentRefs) {
        const s = (r.status || "").toLowerCase();
        const avail = Number(r.availableCommission) || 0;
        const pend = Number(r.pendingCommission) || 0;
        const comm = avail + pend || Number(r.commissionAmount) || 0;
        if (s !== "cancelled") orderVolume += Number(r.orderAmount) || 0;
        if (s === "confirmed") confirmed += avail || comm;
        else if (s === "pending") pending += comm;
        else if (s === "paid") paid += avail || comm;
      }

      return {
        ...agent,
        referralCode: agent.referralCode || agentRefs[0]?.referralCode || "—",
        agentPublicId: agent.agentId || agentRefs[0]?.agentId || `#${agent.id}`,
        referrals: agentRefs,
        referralCount: agentRefs.length,
        confirmed,
        pending,
        paid,
        orderVolume,
      };
    });
  }, [agents, referrals]);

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
              <h2 className="mb-1 fw-bold">All Referral Agents</h2>
              <p className="text-muted mb-0">
                View all registered referral agents, verification status, sales volume, and commissions.
              </p>
            </div>
            <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>

          {!isServiceKeyConfigured() && (
            <Alert variant="warning" className="mb-4">
              Set <code>VITE_REFERRAL_SERVICE_KEY</code> in <code>.env</code> to load per-agent
              referral counts and commission totals alongside the agent roster.
            </Alert>
          )}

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
