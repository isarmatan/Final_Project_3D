import AppLayout from "../layouts/AppLayout";
import "./About.css";

export default function About() {
  return (
    <AppLayout variant="workspace">
      <div className="aboutPage">
        <h1 className="aboutTitle">About the Project</h1>

        <p className="aboutIntro">
          Autonomous Parking Simulator is an academic project that simulates
          autonomous vehicle parking behavior in a configurable parking lot
          environment.
        </p>

        <section className="aboutSection">
          <h2>Project Goals</h2>
          <ul>
            <li>Simulate autonomous parking scenarios</li>
            <li>Evaluate different routing and optimization algorithms</li>
            <li>Analyze efficiency, congestion, and utilization</li>
          </ul>
        </section>

        <section className="aboutSection">
          <h2>Technologies</h2>
          <ul>
            <li>React + TypeScript</li>
            <li>Custom simulation logic</li>
            <li>Modern UI with glass-style design</li>
          </ul>
        </section>

        <section className="aboutSection">
          <h2>Academic Context</h2>
          <p>
            Developed as part of a final-year academic project in Information
            Systems Engineering at Ben-Gurion University of the Negev.
          </p>
        </section>

        <section className="aboutSection">
          <h2>Project Team</h2>
          <ul>
            <li>Matan Isar</li>
            <li>Omer Topzi</li>
            <li>Noa Ioshpe</li>
            <li>Noa Revivo</li>
          </ul>
        </section>
      </div>
    </AppLayout>
  );
}