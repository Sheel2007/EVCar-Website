import { Stage } from '@/components/stage'
import { Throttle } from '@/components/throttle'

const BASE = '/EVCar-Website'
const CODE = 'https://github.com/Sheel2007/EVCar'
const DOC = 'https://docs.google.com/document/d/198ZGn4bPbO_Ejp-BZFpTSupH--6fiNbeu99o9SlmzuQ/edit?usp=sharing'
const INSTAGRAM = 'https://www.instagram.com/runittillitblows/'

const steps = [
  { shot: 'rods', title: 'It started as a stack of tube', body: 'The car is a Switch, a three-wheeler from Switch Labs that schools can build themselves. This stack of steel became the chassis.', img: 'rods', w: 1200, h: 1607, alt: 'Bare steel tubes laid side by side on a wooden rack in the shop' },
  { shot: 'frame', title: 'The stack became a frame', body: 'Floor rails, a roll hoop behind the seat, a second hoop for the windscreen, and the ribs that tie them together.', img: 'frame', w: 1200, h: 1601, alt: 'The team standing behind the unpainted steel frame' },
  { shot: 'paint', title: 'We went with purple', body: 'The bare frame sat on jack stands in the paint booth and came out metallic.', img: 'paint', w: 1200, h: 937, alt: 'The frame in the paint booth, freshly painted purple' },
  { shot: 'motor', title: 'Motor in, wheels on', body: 'The motor lies across the frame behind the seat and drives the single back wheel. The two front wheels steer.', img: 'motor', w: 1200, h: 1605, alt: 'The finned aluminum motor beside the open electronics box, with orange high-voltage cables' },
  { shot: 'electrics', title: 'The battery rides in the nose', body: 'The blue cells sit up front with the battery management unit beside them. High-voltage cable is always orange, so you know what not to touch.', img: 'battery', w: 1200, h: 1604, alt: 'Blue battery cells and control electronics in the open nose of the car' },
  { shot: 'panels', title: 'Panels, glass and one seat', body: 'The windscreen says One Off. Drag to look around it.', img: 'seat', w: 1200, h: 1609, alt: 'The driver’s seat and steering wheel seen from above the hood' },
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
          <h1>Career Center EV</h1>
          <img className="fallback" src={`${BASE}/photos/trailer-front.webp`} alt="The finished purple car on a trailer" width={1200} height={1586} />
          <p className="lede">Students at Arlington Career Center built this electric car. Now we’re teaching it to drive itself.</p>
          <a className="down" href="#build">Scroll to take it apart</a>
        </section>

        <section className="scene" data-shot="intro">
          <div className="copy">
            <h2>One control at a time</h2>
            <p>Handing a whole car to a computer is too much to do at once, so we split it into four phases: throttle, brakes, steering and object detection.</p>
            <p>We finished the throttle in the 2024–25 school year. A Raspberry Pi can now move the car forward.</p>
          </div>
        </section>

        <div id="build" className="booth">
          {steps.map((s) => (
            <section className="scene" data-shot={s.shot} key={s.shot}>
              <div className="copy">
                <h2>{s.title}</h2>
                <p>{s.body}</p>
                <img src={`${BASE}/photos/${s.img}.webp`} width={s.w} height={s.h} alt={s.alt} loading="lazy" style={{ aspectRatio: `${s.w} / ${s.h}` }} />
              </div>
            </section>
          ))}

          <section id="throttle" className="scene" data-shot="board">
            <div className="copy">
              <h2>This board stands in for the pedal</h2>
              <p>The car reads its throttle as a voltage. The Raspberry Pi sends this MCP4725 a number, and the board turns it into that voltage on the car’s throttle port.</p>
              <table>
                <caption>What each part passes on</caption>
                <tbody>
                  <tr><th scope="row">Car battery</th><td>12 V</td></tr>
                  <tr><th scope="row">LM2596 converter</th><td>5 V</td></tr>
                  <tr><th scope="row">Raspberry Pi</th><td>a number, over I²C</td></tr>
                  <tr><th scope="row">MCP4725</th><td>0 to 3.3 V</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section className="scene" data-shot="drive">
          <div className="copy">
            <h2>Try the throttle</h2>
            <p>The touchscreen in the car has the same two settings. Voltage climbs a tenth of a volt each second so the tires can grip, the way it does in <a href={`${CODE}/blob/master/backend.py`}>our code</a>.</p>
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
              <p>A linear actuator will push the brake pedal, with feedback on how well the car is slowing and an override so a person can always take over.</p>
            </div>
          </section>
          <section className="scene" data-shot="steer">
            <div className="copy">
              <h2>Phase 3: Steering</h2>
              <p>Next the computer gets the wheel. We haven’t settled on how it will turn it yet.</p>
            </div>
          </section>
          <section className="scene" data-shot="auto">
            <div className="copy">
              <h2>Phase 4: Object&nbsp;Detection</h2>
              <p>Cameras and computer vision will read the road and decide what the throttle, brakes and steering should do.</p>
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
          <p>Arlington Career Center, Arlington, Virginia</p>
        </footer>
      </main>
    </>
  )
}
