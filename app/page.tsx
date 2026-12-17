import { Stage } from '@/components/stage'
import { Throttle } from '@/components/throttle'

const BASE = '/EVCar-Website'
const CODE = 'https://github.com/Sheel2007/EVCar'
const DOC = 'https://docs.google.com/document/d/198ZGn4bPbO_Ejp-BZFpTSupH--6fiNbeu99o9SlmzuQ/edit?usp=sharing'
const INSTAGRAM = 'https://www.instagram.com/runittillitblows/'

const SWITCH = 'https://theswitchlab.com/'

const steps = [
  {
    shot: 'rods', title: 'It started as steel tubes',
    lead: <>The car is a three-wheeled electric vehicle from <a href={SWITCH}>Switch Labs</a>, a company that makes electric car kits for students to build.</>,
    more: 'These tubes are the raw material for the frame, the skeleton that every other part bolts onto.',
    img: 'rods', w: 1200, h: 1607, focus: '50% 78%', cap: 'The real tubes, on a rack in our shop', alt: 'Bare steel tubes laid side by side on a wooden rack',
  },
  {
    shot: 'frame', title: 'The tubes became a frame',
    lead: 'The frame holds up the wheels, the motor, the battery and the driver.',
    more: 'The tall hoop in the middle is the roll bar. It sits behind the seat to protect the driver if the car ever tips over.',
    img: 'frame', w: 1200, h: 1601, focus: '50% 54%', cap: 'The team with the bare frame', alt: 'The team standing behind the unpainted steel frame',
  },
  {
    shot: 'paint', title: 'We painted it purple',
    lead: 'The bare steel went into a paint booth and came out metallic purple.',
    more: 'A paint booth is a clean, closed room that keeps dust off wet paint. The frame sat on stands so every side could be sprayed.',
    img: 'paint', w: 1200, h: 937, focus: '50% 60%', cap: 'In the booth, just after painting', alt: 'The frame in the paint booth, freshly painted purple',
  },
  {
    shot: 'motor', title: 'The motor went in behind the seat',
    lead: 'One electric motor turns the single back wheel and pushes the car forward. There is no engine and no gas.',
    more: 'The two front wheels do the steering, and springs on all three soak up bumps.',
    img: 'motor', w: 1200, h: 1605, focus: '60% 50%', cap: 'The motor is on the right', alt: 'The finned silver motor beside the open electronics box, with orange cables running between them',
  },
  {
    shot: 'electrics', title: 'The battery went up front',
    lead: 'The blue blocks are the battery. They sit in the nose of the car and power the motor at the back.',
    more: 'The thick orange cables carry that power. Electric cars use orange for high voltage, as a warning not to touch.',
    img: 'battery', w: 1200, h: 1604, focus: '50% 82%', cap: 'Looking down at the battery in the nose', alt: 'Blue battery cells and control electronics in the open nose of the car',
  },
  {
    shot: 'panels', title: 'Then it looked like a car',
    lead: 'Black panels cover the nose, a clear windshield keeps the wind off, and there is one seat for the driver.',
    more: 'At this point a person could drive it. Our project was to let a computer do it. Drag the car to look around it.',
    img: 'seat', w: 1200, h: 1609, focus: '50% 62%', cap: 'The driver’s seat, seen from the front', alt: 'The driver’s seat and steering wheel seen from above the hood',
  },
]

const photos = [
  { img: 'cockpit', w: 1200, h: 892, cap: 'Checking the touchscreen from the driver’s seat.', alt: 'Two students at the car, one in the driver’s seat looking at the dash' },
  { img: 'dash', w: 1200, h: 903, cap: 'The throttle controls, running on a Raspberry Pi in the dash.', alt: 'Dashboard with a touchscreen showing two sliders' },
  { img: 'trailer-front', w: 1200, h: 1586, cap: 'On the trailer and strapped down.', alt: 'The finished purple car on a trailer, seen from the front' },
  { img: 'shop', w: 1200, h: 886, cap: 'In the shop with the lights on underneath.', alt: 'The team around the car, with purple light on the floor beneath it' },
  { img: 'trailer-side', w: 1200, h: 903, cap: 'Side on, with the motor and orange conduit showing.', alt: 'Side view of the car on the trailer while the team ties it down' },
]

export default function Page() {
  return (
    <>
      <Stage />
      <header className="top">
        <nav aria-label="Sections">
          <a href="#build">Build</a>
          <a href="#throttle">Throttle</a>
          <a href="#next">Next</a>
          <a href="#photos">Photos</a>
        </nav>
      </header>

      <main>
        <section id="top" className="hero" data-shot="hero">
          <h1>Grace Hopper EV</h1>
          <img className="fallback" src={`${BASE}/photos/trailer-front.webp`} alt="The finished purple car on a trailer" width={1200} height={1586} />
          <p className="lede">Students at the Grace Hopper Center built this electric car. Now we’re teaching it to drive itself.</p>
          <a className="down" href="#build">Scroll to take it apart</a>
        </section>

        <section className="scene" data-shot="intro">
          <div className="copy">
            <h2>One control at a time</h2>
            <p className="lead">We want this car to drive itself. That is too much to build at once, so we split it into four phases: throttle, brakes, steering and object detection.</p>
            <p>Phase 1 is done. In the 2024–25 school year we got a Raspberry Pi, a computer about the size of a playing card, to move the car forward.</p>
          </div>
        </section>

        <div id="build" className="booth">
          {steps.map((s) => (
            <section className="scene" data-shot={s.shot} key={s.shot}>
              <div className="copy">
                <h2>{s.title}</h2>
                <p className="lead">{s.lead}</p>
                <p>{s.more}</p>
                <figure>
                  <img src={`${BASE}/photos/${s.img}.webp`} width={s.w} height={s.h} alt={s.alt} loading="lazy" style={{ objectPosition: s.focus }} />
                  <figcaption>{s.cap}</figcaption>
                </figure>
              </div>
            </section>
          ))}

          <section id="throttle" className="scene" data-shot="board">
            <div className="copy">
              <h2>Phase 1: Throttle</h2>
              <p className="lead">Press the pedal in this car and it sends a small voltage that tells the motor how fast to spin.</p>
              <p>We got a computer to send the same voltage, so the car can go without a foot on the pedal. This red board does the last step.</p>
              <table>
                <caption>How the signal reaches the motor</caption>
                <tbody>
                  <tr><th scope="row">Car battery</th><td>Supplies 12 volts</td></tr>
                  <tr><th scope="row">LM2596 converter</th><td>Lowers it to 5 volts</td></tr>
                  <tr><th scope="row">Raspberry Pi</th><td>Picks how fast to go</td></tr>
                  <tr><th scope="row">MCP4725 board</th><td>Sends 0 to 3.3 volts</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section className="scene" data-shot="drive">
          <div className="copy">
            <h2>Try the throttle</h2>
            <p>Pick a speed and a time, then start the car. The touchscreen in the real car works the same way. The voltage climbs slowly so the tires can grip, just like in <a href={`${CODE}/blob/master/backend.py`}>our code</a>.</p>
            <Throttle />
          </div>
        </section>

        <div id="next">
          <section className="scene" data-shot="roadmap">
            <div className="copy">
              <h2>Three phases to go</h2>
              <p>Everything past this point is planned, not built. What you see on the car is a sketch of where it could go.</p>
            </div>
          </section>
          <section className="scene" data-shot="brake">
            <div className="copy">
              <h2>Phase 2: Brakes</h2>
              <p className="lead">A linear actuator, a motor that pushes a rod in and out, will press the brake pedal.</p>
              <p>It will check how well the car is slowing down, and a person will always be able to take over.</p>
            </div>
          </section>
          <section className="scene" data-shot="steer">
            <div className="copy">
              <h2>Phase 3: Steering</h2>
              <p className="lead">Next, the computer will turn the steering wheel. We haven’t decided how yet.</p>
            </div>
          </section>
          <section className="scene" data-shot="auto">
            <div className="copy">
              <h2>Phase 4: Object&nbsp;Detection</h2>
              <p className="lead">Cameras will spot lanes, signs, people and other cars.</p>
              <p>The computer will use what they see to decide when to speed up, brake or steer.</p>
            </div>
          </section>
        </div>

        <section id="photos" className="photos" data-opaque>
          <h2>Photos from the shop</h2>
          <div className="grid">
            {photos.map((p) => (
              <figure key={p.img} className={p.img}>
                <img src={`${BASE}/photos/${p.img}.webp`} width={p.w} height={p.h} alt={p.alt} loading="lazy" />
                <figcaption>{p.cap}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <footer className="end" data-shot="end">
          <h2>Follow along</h2>
          <ul>
            <li><a href={INSTAGRAM}>Instagram <span>@runittillitblows</span></a></li>
            <li><a href={CODE}>Code <span>GitHub</span></a></li>
            <li><a href={DOC}>Phase 1 write-up <span>Google Docs</span></a></li>
          </ul>
          <p>Grace Hopper Center, Arlington, Virginia. Formerly Arlington Career Center.</p>
        </footer>
      </main>
    </>
  )
}
