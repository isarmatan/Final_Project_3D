import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../layouts/AppLayout";
import { 
  Save, 
  AlertTriangle, 
  CheckCircle, 
  Eraser, 
  Square, 
  ParkingSquare, 
  LogIn, 
  LogOut, 
  LayoutGrid,
  Loader2,
  Box
} from "lucide-react";
import "./Editor.css";
import Scene3D from "../components/Scene3D";

const API_URL = "http://127.0.0.1:8000";

// --- Types ---
type CellType = "WALL" | "ROAD" | "PARKING" | "ENTRY" | "EXIT";

type CellDTO = {
  x: number;
  y: number;
  type: CellType;
  metadata: Record<string, any>;
};

type GridDTO = {
  width: number;
  height: number;
  cells: CellDTO[];
};

type ErrorDTO = {
  code: string;
  message: string;
  x?: number;
  y?: number;
};

type Tool = {
  id: string;
  label: string;
  icon: React.ReactNode;
  actionType: "PAINT" | "PLACE_ENTRY" | "PLACE_EXIT" | "PLACE_PARKING" | "CLEAR";
  cellType?: CellType;
};

const TOOLS: Tool[] = [
  { id: "wall", label: "Wall", icon: <Square fill="#2b2b2b" />, actionType: "PAINT", cellType: "WALL" },
  { id: "road", label: "Road", icon: <Square fill="#ffffff" stroke="#ccc" />, actionType: "PAINT", cellType: "ROAD" },
  { id: "parking", label: "Parking", icon: <ParkingSquare />, actionType: "PLACE_PARKING" }, // Uses specialized action or PAINT? API says PLACE_PARKING exists
  { id: "entry", label: "Entry", icon: <LogIn />, actionType: "PLACE_ENTRY" },
  { id: "exit", label: "Exit", icon: <LogOut />, actionType: "PLACE_EXIT" },
  { id: "eraser", label: "Erase", icon: <Eraser />, actionType: "CLEAR" },
];

export default function Editor() {
  const nav = useNavigate();
  
  // State
  const [draftId, setDraftId] = useState<string | null>(null);
  const [grid, setGrid] = useState<GridDTO | null>(null);
  const [selectedTool, setSelectedTool] = useState<Tool>(TOOLS[1]); // Default to Road
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<"2D" | "3D">("3D");
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<ErrorDTO[]>([]);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  
  // Initialization State
  const [initWidth, setInitWidth] = useState(20);
  const [initHeight, setInitHeight] = useState(15);

  // Create Draft
  const handleCreateDraft = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/editor/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "blank", width: initWidth, height: initHeight }),
      });
      
      if (!res.ok) throw new Error("Failed to create draft");
      
      const data = await res.json();
      setDraftId(data.draftId);
      setGrid(data.grid);
    } catch (e) {
      console.error(e);
      alert("Failed to initialize editor session.");
    } finally {
      setLoading(false);
    }
  };

  // Handle Cell Click
  const handleCellClick = async (x: number, y: number) => {
    if (!draftId || !selectedTool) return;

    const payload = {
      action: {
        type: selectedTool.actionType,
        x,
        y,
        cellType: selectedTool.cellType,
      }
    };

    try {
      const res = await fetch(`${API_URL}/editor/drafts/${draftId}/actions:apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      
      if (data.ok) {
        setGrid(data.grid);
        // Clear specific validation error for this cell if it existed
        setValidationErrors(prev => prev.filter(e => e.x !== x || e.y !== y));
      } else {
        // Show error notification or tooltip
        console.warn("Action failed:", data.error);
        // Temporarily add to validation errors to show feedback
        setValidationErrors(prev => [...prev, data.error]);
        // Remove it after 3 seconds
        setTimeout(() => {
          setValidationErrors(prev => prev.filter(e => e !== data.error));
        }, 3000);
      }
    } catch (e) {
      console.error("Network error applying action", e);
    }
  };

  // Validate Draft
  const handleValidate = async () => {
    if (!draftId) return;
    try {
      const res = await fetch(`${API_URL}/editor/drafts/${draftId}:validate`, {
        method: "POST"
      });
      const data = await res.json();
      setValidationErrors(data.errors || []);
      if (data.ok) {
        // Maybe show a success toast
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Save Draft
  const handleSave = async () => {
    if (!draftId || !saveName.trim()) return;
    
    try {
      setSaving(true);
      setSaveError(null);
      
      const res = await fetch(`${API_URL}/editor/drafts/${draftId}:save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: saveName })
      });
      
      const data = await res.json();
      
      if (data.ok) {
        setSaveDialogOpen(false);
        // Navigate to saved layouts or show success
        nav("/layouts");
      } else {
        setValidationErrors(data.errors || []);
        if (data.errors.some((e: ErrorDTO) => e.code === "NAME_TAKEN")) {
            setSaveError("Name already taken.");
        } else {
            setSaveDialogOpen(false); // Close dialog if it's a grid error
        }
      }
    } catch (e) {
      setSaveError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  // Render Grid
  const renderGrid = () => {
    if (!grid) return null;

    // Create 2D array for easier rendering
    const rows = Array.from({ length: grid.height }, () => Array(grid.width).fill(null));
    grid.cells.forEach(cell => {
      if (cell.x < grid.width && cell.y < grid.height) {
        rows[cell.y][cell.x] = cell;
      }
    });

    return (
      <div 
        className="editorGrid" 
        style={{ 
          gridTemplateColumns: `repeat(${grid.width}, 32px)`,
          gridTemplateRows: `repeat(${grid.height}, 32px)`
        }}
        onMouseLeave={() => {/* handle drag end if we implement drag */}}
      >
        {rows.map((row, y) => (
          row.map((cell: CellDTO | null, x: number) => {
            if (!cell) return null; // Should not happen given init
            
            // Check for error on this cell
            const hasError = validationErrors.some(e => e.x === x && e.y === y);
            
            return (
              <div
                key={`${x}-${y}`}
                className={`editorCell cell-${cell.type} ${hasError ? "cell-error" : ""}`}
                onClick={() => handleCellClick(x, y)}
                title={`(${x},${y}) ${cell.type}`}
                style={hasError ? { outline: "2px solid red", zIndex: 10 } : {}}
              />
            );
          })
        ))}
      </div>
    );
  };

  return (
    <AppLayout variant="workspace">
      {!draftId ? (
        // --- Initialization Screen ---
        <div className="editorPage" style={{ justifyContent: "center", alignItems: "center" }}>
           <div className="card" style={{ width: 400, padding: 32 }}>
             <h2 className="cardTitle" style={{ marginBottom: 8 }}>Create New Parking Lot</h2>
             <p className="cardSub" style={{ marginBottom: 24 }}>Set the dimensions for your new grid.</p>
             
             <div style={{ marginBottom: 16 }}>
               <label className="fieldLabel" style={{ display: "block", marginBottom: 8 }}>Width (Cells)</label>
               <input 
                 type="number" 
                 className="numInput" 
                 style={{ width: "100%" }}
                 value={initWidth}
                 onChange={(e) => setInitWidth(Number(e.target.value))}
                 min={5} max={50}
               />
             </div>
             
             <div style={{ marginBottom: 24 }}>
               <label className="fieldLabel" style={{ display: "block", marginBottom: 8 }}>Height (Cells)</label>
               <input 
                 type="number" 
                 className="numInput" 
                 style={{ width: "100%" }}
                 value={initHeight}
                 onChange={(e) => setInitHeight(Number(e.target.value))}
                 min={5} max={50}
               />
             </div>
             
             <button 
                className="btnPrimary" 
                style={{ width: "100%", justifyContent: "center" }}
                onClick={handleCreateDraft}
                disabled={loading}
             >
               {loading ? <Loader2 className="spinner" size={16} /> : "Create Draft"}
             </button>
           </div>
        </div>
      ) : (
        // --- Main Editor UI ---
        <div className="editorPage">
        {/* Header */}
        <div className="editorHeader">
          <div className="editorTitleGroup">
            <h1 className="editorTitle">Parking Lot Editor</h1>
            <p className="editorSubtitle">{loading ? "Initializing..." : "Draft Mode"}</p>
          </div>
          
          <div className="editorToolbar">
            <div className="viewToggle" style={{ marginRight: 16, borderRight: "1px solid #eee", paddingRight: 16 }}>
              <button 
                className={`toolBtn ${viewMode === "2D" ? "active" : ""}`}
                onClick={() => setViewMode("2D")}
                title="2D View"
              >
                <div className="toolIcon"><LayoutGrid size={20} /></div>
                <span className="toolLabel">2D</span>
              </button>
              <button 
                className={`toolBtn ${viewMode === "3D" ? "active" : ""}`}
                onClick={() => setViewMode("3D")}
                title="3D View"
              >
                <div className="toolIcon"><Box size={20} /></div>
                <span className="toolLabel">3D</span>
              </button>
            </div>

            {TOOLS.map(tool => (
              <button
                key={tool.id}
                className={`toolBtn ${selectedTool.id === tool.id ? "active" : ""}`}
                onClick={() => setSelectedTool(tool)}
                title={tool.label}
              >
                <div className="toolIcon">{tool.icon}</div>
                <span className="toolLabel">{tool.label}</span>
              </button>
            ))}
          </div>

          <div className="editorActions">
             <button className="btnPrimary" onClick={() => { handleValidate(); setSaveDialogOpen(true); }}>
               <Save size={16} style={{ marginRight: 8 }} />
               Save Layout
             </button>
          </div>
        </div>

        <div className="editorWorkspace">
          {/* Sidebar */}
          <div className="editorSidebar">
             <div className="sidebarSection">
               <span className="sidebarTitle">Validation</span>
               <div className="validationList">
                 {validationErrors.length === 0 ? (
                   <div className="validationItem success">
                     <CheckCircle size={16} />
                     <span>No errors found.</span>
                   </div>
                 ) : (
                   validationErrors.map((err, idx) => (
                     <div key={idx} className="validationItem error">
                       <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                       <span>
                         {err.message} 
                         {err.x !== undefined && ` at (${err.x}, ${err.y})`}
                       </span>
                     </div>
                   ))
                 )}
               </div>
               <button className="btnGhost" onClick={handleValidate}>
                 Re-validate
               </button>
             </div>
             
             <div className="sidebarSection">
               <span className="sidebarTitle">Instructions</span>
               <p style={{ fontSize: "0.85rem", color: "#666", lineHeight: 1.5 }}>
                 Select a tool and click on the grid to paint. 
                 <br/><br/>
                 <strong>Entries</strong> and <strong>Exits</strong> must be placed on the boundary.
                 <br/><br/>
                 Ensure all Parking spots are reachable.
               </p>
             </div>
          </div>

          {/* Canvas */}
          <div className={`editorCanvasContainer ${viewMode === "3D" ? "mode-3d" : ""}`}>
            {loading ? (
              <Loader2 className="spinner" size={48} />
            ) : viewMode === "3D" ? (
              <Scene3D grid={grid} onCellClick={handleCellClick} />
            ) : (
              renderGrid()
            )}
          </div>
        </div>
      </div>
      )}

      {/* Save Dialog */}
      {saveDialogOpen && (
        <div className="saveDialog">
          <div className="saveDialogContent">
             <h2 className="cardTitle">Save Parking Lot</h2>
             <p className="cardSub">Give your parking lot a unique name.</p>
             
             <div>
               <label className="fieldLabel" style={{ marginBottom: 8, display: "block" }}>Name</label>
               <input 
                 className="numInput" 
                 style={{ width: "100%", textAlign: "left" }} 
                 value={saveName}
                 onChange={e => setSaveName(e.target.value)}
                 placeholder="e.g. Downtown Garage A"
               />
               {saveError && <p style={{ color: "red", fontSize: "0.8rem", marginTop: 4 }}>{saveError}</p>}
             </div>

             <div className="dialogButtons">
               <button className="btnGhost" onClick={() => setSaveDialogOpen(false)}>Cancel</button>
               <button className="btnPrimary" onClick={handleSave} disabled={saving}>
                 {saving ? "Saving..." : "Save"}
               </button>
             </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
