import { useEffect, useState } from "react";
import AppLayout from "../layouts/AppLayout";
import "./Stats.css";

const API_URL = "http://127.0.0.1:8000";

type SimHistoryItem = {
  id: string;
  name?: string;
  created_at: string;
  parking_lot_id?: string;
  grid_width?: number;
  grid_height?: number;

  initial_active_cars_configured: number;
  max_arriving_cars_configured: number;

  total_steps: number;
  total_cars: number;
  total_parked: number;
  total_failed_plans: number;
  status: string;

  initial_active_cars_exited: number;
  arriving_cars_spawned: number;
  arriving_cars_parked: number;

  average_steps_to_park?: number;
  average_steps_to_exit?: number;
};

export default function Stats() {
  const [items, setItems] = useState<SimHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await fetch(`${API_URL}/simulation/history`);
        if (!res.ok) throw new Error("Failed to fetch history");
        const data = await res.json();
        setItems(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleString();
  };

  const getStatusClass = (status: string) => {
    if (status === "COMPLETED") return "completed";
    if (status === "MAX_STEPS_REACHED") return "partial";
    return "failed";
  };

  return (
    <AppLayout variant="workspace">
      <div className="statsPage">
        <header className="statsHeader">
          <div>
            <h1 className="statsTitle">Simulation History</h1>
            <p className="statsSubtitle">Review performance metrics from previous simulation runs.</p>
          </div>
        </header>

        {loading && <div className="loadingState">Loading history...</div>}
        {error && <div className="errorState">Error: {error}</div>}

        {!loading && !error && items.length === 0 && (
          <div className="emptyState">No simulation history found. Run a simulation to see results here.</div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="statsTableContainer">
            <table className="statsTable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Layout</th>
                  <th>Initial Batch</th>
                  <th>Arrivals</th>
                  <th>Efficiency (Avg Steps)</th>
                  <th>Total Steps</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.created_at)}</td>
                    <td><b>{item.name || "Untitled"}</b></td>
                    <td>
                      <span className={`statusBadge ${getStatusClass(item.status)}`}>
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td>
                      {item.grid_width && item.grid_height 
                        ? `${item.grid_width}x${item.grid_height}` 
                        : "Unknown"}
                    </td>
                    <td>
                      <div className="statMetric">
                        <span className="statMetricVal">
                          {item.initial_active_cars_exited} / {item.initial_active_cars_configured}
                        </span>
                        <span className="statMetricSub">Exited / Requested</span>
                      </div>
                    </td>
                    <td>
                      <div className="statMetric">
                        <span className="statMetricVal">
                          {item.arriving_cars_parked} / {item.max_arriving_cars_configured}
                        </span>
                        <span className="statMetricSub">Parked / Max Allowed</span>
                      </div>
                    </td>
                    <td>
                      <div className="statMetric">
                        <span className="statMetricVal">
                          {item.average_steps_to_exit ? `Exit: ${item.average_steps_to_exit.toFixed(1)}` : "-"}
                        </span>
                        <span className="statMetricVal">
                          {item.average_steps_to_park ? `Park: ${item.average_steps_to_park.toFixed(1)}` : "-"}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="statMetric">
                        <span className="statMetricVal">{item.total_steps}</span>
                        <span className="statMetricSub">{item.total_failed_plans} failures</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppLayout>
  );
}