import { computeEta, haversineKm } from "./geo";
import type { Shipment } from "./types";

export type RiskLevel = "low" | "medium" | "high";

export interface DelayAssessment {
  shipmentId: string;
  trackingNumber: string;
  level: RiskLevel;
  score: number;
  reasons: string[];
  recommendation: string;
}

const CLOSED: Shipment["status"][] = ["delivered", "cancelled"];

function minutesSince(value: string | null, now: Date): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return null;
  return (now.getTime() - t) / 60000;
}

/**
 * Rule-based delay risk assessment for the dispatch delay assistant.
 * It is deterministic and uses only shipment data (no external AI service).
 */
export function assessDelayRisk(shipment: Shipment, now: Date = new Date()): DelayAssessment {
  const base = {
    shipmentId: shipment.id,
    trackingNumber: shipment.tracking_number,
  };

  if (shipment.status === "delivered") {
    return { ...base, level: "low", score: 0, reasons: ["Shipment delivered."], recommendation: "No action needed." };
  }
  if (shipment.status === "cancelled") {
    return { ...base, level: "low", score: 0, reasons: ["Shipment cancelled."], recommendation: "No action needed." };
  }

  let score = 0;
  const reasons: string[] = [];
  const recommendations: string[] = [];

  if (!shipment.driver_id) {
    score += 35;
    reasons.push("No driver is assigned.");
    recommendations.push("Assign an available driver.");
  }

  const staleMinutes = minutesSince(shipment.last_location_at, now);
  const moving = shipment.status === "in_transit" || shipment.status === "picked_up";

  if (moving && staleMinutes === null) {
    score += 25;
    reasons.push("No GPS location has been received yet.");
    recommendations.push("Ask the driver to start location sharing or use simulated GPS.");
  } else if ((moving || shipment.status === "assigned") && staleMinutes !== null && staleMinutes > 10) {
    const penalty = staleMinutes > 30 ? 30 : 15;
    score += penalty;
    reasons.push(`Last GPS update was ${Math.round(staleMinutes)} minutes ago.`);
    recommendations.push("Contact the driver to confirm connectivity and location sharing.");
  }

  if (shipment.current_lat !== null && shipment.current_lng !== null) {
    const eta = computeEta(
      { lat: shipment.current_lat, lng: shipment.current_lng },
      { lat: shipment.destination_lat, lng: shipment.destination_lng },
      now
    );
    if (shipment.estimated_delivery_at) {
      const promised = new Date(shipment.estimated_delivery_at);
      if (!Number.isNaN(promised.getTime())) {
        const lateMinutes = (eta.etaAt.getTime() - promised.getTime()) / 60000;
        if (lateMinutes > 60) {
          score += 40;
          reasons.push(`Estimated arrival is about ${Math.round(lateMinutes)} minutes after the promised time.`);
          recommendations.push("Notify the customer of the revised ETA or reassign the route.");
        } else if (lateMinutes > 15) {
          score += 20;
          reasons.push(`Estimated arrival is about ${Math.round(lateMinutes)} minutes after the promised time.`);
          recommendations.push("Monitor the route and prepare a customer update.");
        } else if (lateMinutes <= 0 && moving) {
          reasons.push("Estimated arrival is on or before the promised time.");
        }
      }
    }
  } else if (shipment.estimated_delivery_at && shipment.status === "in_transit") {
    const lateMinutes = (now.getTime() - new Date(shipment.estimated_delivery_at).getTime()) / 60000;
    if (lateMinutes > 0) {
      score += 20;
      reasons.push(`Promised time passed ${Math.round(lateMinutes)} minutes ago.`);
      recommendations.push("Confirm the shipment position with the driver.");
    }
  }

  if (shipment.estimated_delivery_at) {
    const promised = new Date(shipment.estimated_delivery_at);
    if (!Number.isNaN(promised.getTime()) && promised.getTime() < now.getTime()) {
      score += 20;
      reasons.push("The promised delivery time has passed.");
      recommendations.push("Update the customer and set a new delivery target.");
    }
  }

  if (shipment.status === "created") {
    reasons.push("Shipment is waiting for dispatch.");
    recommendations.push("Assign a driver to start delivery.");
  }

  if (
    shipment.status === "in_transit" &&
    shipment.estimated_delivery_at &&
    shipment.current_lat !== null &&
    shipment.current_lng !== null
  ) {
    const remaining = haversineKm(
      { lat: shipment.current_lat, lng: shipment.current_lng },
      { lat: shipment.destination_lat, lng: shipment.destination_lng }
    );
    if (remaining < 1 && !movementRecent(shipment.last_location_at, now)) {
      score += 10;
      reasons.push("Vehicle is near the destination but has not reported recently.");
      recommendations.push("Confirm arrival and collect proof of delivery.");
    }
  }

  const level: RiskLevel = score >= 50 ? "high" : score >= 20 ? "medium" : "low";
  if (reasons.length === 0) reasons.push("No delay indicators found.");
  if (recommendations.length === 0) recommendations.push("No action needed. Keep monitoring.");

  return {
    ...base,
    level,
    score: Math.min(100, score),
    reasons,
    recommendation: recommendations[0],
  };
}

function movementRecent(lastLocationAt: string | null, now: Date): boolean {
  const m = minutesSince(lastLocationAt, now);
  return m !== null && m <= 5;
}

export function rankRiskyShipments(shipments: Shipment[], now: Date = new Date()): DelayAssessment[] {
  const order: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 };
  return shipments
    .map((s) => assessDelayRisk(s, now))
    .sort((a, b) => order[a.level] - order[b.level] || b.score - a.score);
}
