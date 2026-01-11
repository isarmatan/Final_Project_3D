import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppLayout from "../layouts/AppLayout";
import { Play, Pause, SkipBack, SkipForward, RotateCcw, AlertTriangle, Loader2, Save, Check, LayoutGrid, Box } from "lucide-react";
import "./Simulation.css";
import Simulation3D from "../components/Simulation3D";

// --- Types ---
type SimConfig = {
  planning_horizon: number;
  goal_reserve_horizon: number;
  arrival_lambda: number;
  max_arriving_cars: number;
  initial_parked_cars: number;
  initial_active_cars: number;
  initial_active_exit_rate: number;
  max_steps: number;
};

type NewLayout = {
  length: number;
  width: number;
  entries: number;
  exits: number;
  totalSpots: number;
};

type GridCell = {
  x: number;
  y: number;
  type: "WALL" | "ROAD" | "PARKING" | "ENTRY" | "EXIT";
  metadata: any;
};

type GridData = {
  width: number;
  height: number;
  cells: GridCell[];
};

type Timestep = {
  t: number;
  cars: Record<string, [number, number]>; // car_id -> [x, y]
};

type SimResponse = {
  grid: GridData;
  timesteps: Timestep[];
  meta: {
    status: string;
    message?: string;
    total_steps: number;
    total_cars: number;
    total_parked: number;
    total_failed_plans: number;

    initial_active_cars_configured: number;
    initial_active_cars_exited: number;
    
    max_arriving_cars_configured: number;
    arriving_cars_spawned: number;
    arriving_cars_parked: number;
    
    average_steps_to_park?: number;
    average_steps_to_exit?: number;
  };
};

const API_URL = "http://127.0.0.1:8000";
const CONFIG_KEY = "sim_config_v1";
const LAYOUT_KEY = "parking_layout_v1";

const CELL_SIZE = 32;
const COLORS = {
  WALL: "#2b2b2b",
  ROAD: "#ffffff",
  PARKING: "#fff4cc",
  ENTRY: "#d9f7d9",
  EXIT: "#ffd6d6",
  CAR: "#1e90ff",
  CAR_TEXT: "#ffffff",
  GRID_LINE: "#e0e0e0",
};

export default function Simulation() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const layoutId = params.get("layout");

  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SimResponse | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [viewMode, setViewMode] = useState<"2D" | "3D">("3D");
  
  // Persistence
  const [reqPayload, setReqPayload] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Canvas Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Load Configs & Fetch
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        setSaved(false);

        // 1. Read Config
        const rawConfig = sessionStorage.getItem(CONFIG_KEY);
        if (!rawConfig) throw new Error("Missing simulation configuration.");
        const config: SimConfig = JSON.parse(rawConfig);

        // 2. Prepare Payload
        let payload: any = { ...config };

        if (layoutId === "new") {
          const rawLayout = sessionStorage.getItem(LAYOUT_KEY);
          if (!rawLayout) throw new Error("Missing new layout parameters.");
          const layout: NewLayout = JSON.parse(rawLayout);
          
          payload.source = "generate";
          payload.width = layout.width;
          payload.height = layout.length; // Mapping length to height
          payload.rules = {
            num_entries: layout.entries,
            num_exits: layout.exits,
            num_parking_spots: layout.totalSpots,
          };
        } else if (layoutId) {
          payload.source = "load";
          payload.parkingLotId = layoutId;
        } else {
          throw new Error("No layout specified.");
        }
        
        setReqPayload(payload);

        // 3. Fetch
        const res = await fetch(`${API_URL}/simulation/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`Simulation failed: ${res.statusText}\n${txt}`);
        }

        const result: SimResponse = await res.json();
        setData(result);
        setStepIndex(0);
      } catch (err: any) {
        console.error(err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [layoutId]);

  // Playback Loop
  useEffect(() => {
    let interval: number;
    if (isPlaying && data) {
      interval = setInterval(() => {
        setStepIndex((prev) => {
          if (prev >= data.timesteps.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 100); // 100ms per step
    }
    return () => clearInterval(interval);
  }, [isPlaying, data]);

  // Draw Canvas Effect (2D)
  useEffect(() => {
    if (viewMode !== "2D") return;
    
    const canvas = canvasRef.current;
    if (!canvas || !data) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { grid, timesteps } = data;
    const currentStep = timesteps[stepIndex];

    // 1. Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 2. Draw Grid (Static)
    grid.cells.forEach((cell) => {
      const px = cell.x * CELL_SIZE;
      const py = cell.y * CELL_SIZE;

      ctx.fillStyle = COLORS[cell.type] || "#pink";
      ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
      
      ctx.strokeStyle = COLORS.GRID_LINE;
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, CELL_SIZE, CELL_SIZE);
    });

    // 3. Draw Cars (Dynamic)
    if (currentStep && currentStep.cars) {
      Object.entries(currentStep.cars).forEach(([id, [cx, cy]]) => {
        const px = cx * CELL_SIZE + CELL_SIZE / 2;
        const py = cy * CELL_SIZE + CELL_SIZE / 2;
        const radius = CELL_SIZE * 0.35;

        // Circle
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, 2 * Math.PI);
        ctx.fillStyle = COLORS.CAR;
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Text
        ctx.fillStyle = COLORS.CAR_TEXT;
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id.slice(0, 3), px, py);
      });
    }
  }, [data, stepIndex, viewMode]);

  // Compute Canvas Size
  const canvasSize = useMemo(() => {
    if (!data) return { width: 800, height: 600 };
    return {
      width: data.grid.width * CELL_SIZE,
      height: data.grid.height * CELL_SIZE,
    };
  }, [data]);

  // Handlers
  const togglePlay = () => setIsPlaying(!isPlaying);
  const restart = () => {
    setIsPlaying(false);
    setStepIndex(0);
  };
  const nextStep = () => setStepIndex((i) => Math.min(i + 1, (data?.timesteps.length || 1) - 1));
  const prevStep = () => setStepIndex((i) => Math.max(i - 1, 0));

  const handleSave = async () => {
    if (!data || !reqPayload || saved) return;
    
    const name = window.prompt("Enter a name for this simulation result:", "My Simulation");
    if (!name) return; // Cancelled

    try {
      setSaving(true);
      const payload = {
          name,
          request: reqPayload,
          meta: data.meta,
          grid_width: data.grid.width,
          grid_height: data.grid.height
      };
      
      const res = await fetch(`${API_URL}/simulation/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ detail: res.statusText }));
        const errorMessage = typeof errorData.detail === 'string' 
            ? errorData.detail 
            : JSON.stringify(errorData.detail, null, 2);
        throw new Error(`Failed to save results: ${errorMessage}`);
      }
      
      setSaved(true);
    } catch (err: any) {
      console.error(err);
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout variant="workspace">
      <div className="simPage">
        {/* Header */}
        <div className="simHeader">
          <div className="simTitleGroup">
            <h1 className="simTitle">Simulation</h1>
            {data && (
              <span className={`statusBadge ${data.meta.status === "COMPLETED" ? "success" : "warning"}`}>
                {data.meta.status}
              </span>
            )}
          </div>
          
          <div className="simControls">
             <div className="viewToggle" style={{ marginRight: 16, borderRight: "1px solid #eee", paddingRight: 16, display: "flex", gap: "0.5rem" }}>
              <button 
                className={`iconBtn ${viewMode === "2D" ? "primary" : ""}`}
                onClick={() => setViewMode("2D")}
                title="2D View"
                style={{ width: "auto", padding: "0 8px", gap: "6px" }}
              >
                <LayoutGrid size={18} />
                <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>2D</span>
              </button>
              <button 
                className={`iconBtn ${viewMode === "3D" ? "primary" : ""}`}
                onClick={() => setViewMode("3D")}
                title="3D View"
                style={{ width: "auto", padding: "0 8px", gap: "6px" }}
              >
                <Box size={18} />
                <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>3D</span>
              </button>
            </div>

             {data && (
               <>
                 <span className="stepCounter">
                   Step {stepIndex} / {data.timesteps.length - 1}
                 </span>
                 <div className="controlGroup">
                   <button className="iconBtn" onClick={restart} title="Restart">
                     <RotateCcw size={18} />
                   </button>
                   <button className="iconBtn" onClick={prevStep} disabled={stepIndex <= 0} title="Previous">
                     <SkipBack size={18} />
                   </button>
                   <button className="iconBtn primary" onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}>
                     {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                   </button>
                   <button className="iconBtn" onClick={nextStep} disabled={!data || stepIndex >= data.timesteps.length - 1} title="Next">
                     <SkipForward size={18} />
                   </button>
                 </div>
                 
                 <div className="controlGroup">
                    <button 
                        className={`iconBtn ${saved ? 'success' : ''}`} 
                        onClick={handleSave} 
                        disabled={saving || saved}
                        title={saved ? "Saved" : "Save Results"}
                    >
                        {saving ? <Loader2 className="spinner" size={18} /> : (saved ? <Check size={18} /> : <Save size={18} />)}
                    </button>
                 </div>
               </>
             )}
             <button className="btnGhost" onClick={() => nav("/layout")}>
               Close
             </button>
          </div>
        </div>

        {/* Content */}
        <div className="simContent">
          {loading && (
            <div className="loadingContainer">
              <Loader2 className="spinner" size={48} />
              <p>Running simulation...</p>
              <p className="subText">This may take a few seconds.</p>
            </div>
          )}

          {error && (
            <div className="errorContainer">
              <AlertTriangle className="errorIcon" size={48} />
              <h2>Simulation Error</h2>
              <p>{error}</p>
              <button className="btnPrimary" onClick={() => nav("/config")}>
                Return to Config
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <div className={`canvasContainer ${viewMode === "3D" ? "mode-3d" : ""}`}>
              {viewMode === "3D" ? (
                <div className="canvasWrapper3D">
                  <Simulation3D 
                    grid={data.grid} 
                    timesteps={data.timesteps} 
                    currentStepIndex={stepIndex} 
                  />
                </div>
              ) : (
                <div className="canvasWrapper" style={{ width: canvasSize.width, height: canvasSize.height }}>
                  <canvas
                    ref={canvasRef}
                    width={canvasSize.width}
                    height={canvasSize.height}
                    className="simCanvas"
                  />
                </div>
              )}
              <div className="simStats">
                <div className="statGroup">
                  <div className="statGroupTitle">Initial Batch</div>
                  <div className="statRow">
                    <span className="statLabel">Served (Exited)</span>
                    <span className="statValue">
                      {data.meta.initial_active_cars_exited} / {data.meta.initial_active_cars_configured}
                    </span>
                  </div>
                  {data.meta.average_steps_to_exit ? (
                    <div className="statRow">
                      <span className="statLabel">Avg Steps</span>
                      <span className="statValue">{data.meta.average_steps_to_exit.toFixed(1)}</span>
                    </div>
                  ) : null}
                </div>

                <div className="statDivider" />

                <div className="statGroup">
                  <div className="statGroupTitle">Arrivals</div>
                  <div className="statRow">
                    <span className="statLabel">Served (Parked)</span>
                    <span className="statValue">
                      {data.meta.arriving_cars_parked} / {data.meta.max_arriving_cars_configured}
                    </span>
                  </div>
                  {data.meta.average_steps_to_park ? (
                    <div className="statRow">
                      <span className="statLabel">Avg Steps</span>
                      <span className="statValue">{data.meta.average_steps_to_park.toFixed(1)}</span>
                    </div>
                  ) : null}
                </div>

                <div className="statDivider" />

                <div className="statGroup">
                  <div className="statGroupTitle">Global</div>
                  <div className="statRow">
                    <span className="statLabel">Total Steps</span>
                    <span className="statValue">{data.meta.total_steps}</span>
                  </div>
                  <div className="statRow">
                     <span className="statLabel">Failures</span>
                     <span className="statValue">{data.meta.total_failed_plans}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
