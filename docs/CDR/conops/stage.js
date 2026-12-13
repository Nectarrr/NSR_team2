import { coastCam, parked, renderNPR, sceneFixed } from "./world.js";
import { overview, overviewConnections } from "./overview.js";
import { aircraftFor } from "./mission.js";

const width = 1000;
const height = 680;
const ink = "#252b30";
const blue = "#1647cf";
const red = "#b32424";
const camera = coastCam;
const shipCare = [-19, 29, 5.2];
const iceCare = [9, 48, 6.4];
const destinations = {
  hospital: {care: [61, -39, 5], arrival: [55, -29, 11]},
  hospitalB: {care: [79, -55, 12], arrival: [82, -43, 13], model: [79, -55, 9, 2.1, 1]},
};
const hospitalCargo = [60, -35, 4.5];
const hospitalLoading = [55, -29, 10, .66, 1];
const iceCargoApproach = [11, 48, 14, .72, 1];
const seaMeeting = [6, 47, 0, 1, 1];
const hullLabels = { ship: [-28, 36, 0], ice: [22, 56, 1] };
const staticModels = Object.entries(sceneFixed).filter(([id]) => !["satellite", "icebreaker"].includes(id));
const crop = {width:340, height:190};
const overviewLinks = overviewConnections();
const waveSeeds = [];
for (let y = -20; y < 110; y += 4.5) {
  for (let x = -125; x < 125; x += 9) {
    const phase = Math.sin(x * .71 + y * 1.1);
    waveSeeds.push([x, y, phase]);
  }
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = t => t * t * (3 - 2 * t);
const aircraftCare = pose => [pose[0] - 2, pose[1], pose[2] - 1.6];

function flightPlan(path,revised,destination = "hospital") {
  const {mesh} = aircraftFor(path,revised,destination);
  const isAirplane = mesh === "cesna_airplane";
  const facility = destinations[destination];
  return {
    mesh, facility,
    pickup: [...(path === "ice" ? [13,39,16] : [-16,20,15]),isAirplane ? .91 : .74,1],
    arrival: [...facility.arrival,isAirplane ? .91 : .65,1],
  };
}

function project(point, pose = camera) {
  const [a, b, scale, ox, oy, oz] = pose;
  const [x,y,z] = [point[0] - ox, point[1] - oy, point[2] - oz];
  const rotX = x * Math.cos(a) - y * Math.sin(a);
  const rotY = x * Math.sin(a) + y * Math.cos(a);
  return [width * .5 + rotX * scale, height * .52 + (rotY * Math.sin(b) - z * Math.cos(b)) * scale];
}

function flight(from, to, t) {
  const pose = mix(from, to, t);
  pose[2] += 7 * Math.sin(Math.PI * t);
  return pose;
}

export function sampleScene(current, path, revised) {
  const {motion, cargo} = current.beat;
  const plan = flightPlan(path,revised,current.mission?.destination);
  const {pickup, arrival, facility, mesh} = plan;
  const t = smooth(current.progress);
  const atSea = path === "ice" ? iceCare : shipCare;
  let aircraft = parked[mesh];
  let ice = sceneFixed.icebreaker;
  let patient = shipCare;
  let supplies = cargo === "hospital" ? hospitalCargo : null;
  let transfer = null;
  switch (motion) {
    case "iceTransfer":
      patient = mix(shipCare, iceCare, t);
      transfer = [shipCare, iceCare, t];
      break;
    case "iceCare":
      patient = iceCare;
      break;
    case "flyIn":
      patient = atSea;
      aircraft = flight(parked[mesh],pickup,t);
      break;
    case "embark":
      aircraft = pickup;
      patient = mix(atSea,aircraftCare(pickup),t);
      transfer = [atSea,aircraftCare(pickup),t];
      break;
    case "flyOut":
      aircraft = flight(pickup, arrival, t);
      patient = aircraftCare(aircraft);
      break;
    case "arrived":
      aircraft = arrival;
      patient = aircraftCare(aircraft);
      break;
    case "handover":
      aircraft = arrival;
      patient = mix(aircraftCare(arrival),facility.care,t);
      transfer = [aircraftCare(arrival),facility.care,t];
      break;
    case "received":
      aircraft = arrival;
      patient = facility.care;
      break;
    case "cargoCollect":
      aircraft = flight(parked[mesh],hospitalLoading,t);
      break;
    case "cargoLoad":
      aircraft = hospitalLoading;
      supplies = mix(hospitalCargo,aircraftCare(aircraft),t);
      transfer = [hospitalCargo,aircraftCare(aircraft),t];
      break;
    case "cargoAir":
      aircraft = flight(hospitalLoading,iceCargoApproach,t);
      supplies = aircraftCare(aircraft);
      transfer = [aircraftCare(hospitalLoading),supplies,1];
      break;
    case "cargoUnload":
      aircraft = iceCargoApproach;
      supplies = mix(aircraftCare(aircraft),iceCare,t);
      transfer = [aircraftCare(aircraft),iceCare,t];
      break;
    case "cargoSail":
    case "cargoTransfer":
    case "cargoReceived": {
      ice = motion === "cargoSail" ? mix(sceneFixed.icebreaker, seaMeeting, t) : seaMeeting;
      const onDeck = [ice[0] - 9, ice[1], 6.4];
      if (motion === "cargoSail") aircraft = flight(iceCargoApproach,parked[mesh],smooth(Math.min(1,t*1.7)));
      supplies = motion === "cargoSail" ? onDeck : motion === "cargoTransfer" ? mix(onDeck, shipCare, t) : shipCare;
      if (motion === "cargoTransfer") transfer = [onDeck, shipCare, t];
      break;
    }
  }
  return {aircraft, ice, patient, supplies, transfer, plan};
}

export function createStageRenderer(root) {
  const canvas = root.querySelector("#world");
  const context = canvas.getContext("2d", {alpha:false});
  const land = document.createElement("canvas");
  const landContext = land.getContext("2d", {alpha:false});
  let baseKey;
  const movingLayers = new Map();
  const tags = Object.fromEntries([...root.querySelectorAll("[data-pin]")].map(node => [node.dataset.pin, node]));
  const stations = Object.fromEntries([...root.querySelectorAll("[data-station]")].map(node => [node.dataset.station, node]));
  function drawBackground(ctx) {
    ctx.fillStyle = "#fafbf9";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#d5dbdc";
    ctx.lineWidth = .55;
    ctx.beginPath();
    for (const [x, y, phase] of waveSeeds) {
      for (let i = 0; i < 7; i++) {
        const [px, py] = project([x + i * (3 + phase * 1.2) / 6, y + .24 * Math.sin(i * .85 + phase * 3), -.05]);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
    }
    ctx.stroke();
  }

  function place(node, [x, y]) {
    node.style.left = 100 * x / width + "%";
    node.style.top = 100 * y / height + "%";
  }

  function pulse([x, y], kind, t, radius = 7) {
    context.lineWidth = 2;
    context.strokeStyle = kind === "medical" ? red : blue;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.stroke();
    context.globalAlpha = 1 - t * .75;
    context.beginPath();
    context.arc(x, y, radius + 6 + 19 * t, 0, 2 * Math.PI);
    context.stroke();
    context.globalAlpha = 1;
  }

  function arrow([x, y], [a, b], progress, {
    color = blue, dash = [5,4], bend = 25, alpha = 1, weight = 1.8, twoWay = false, moving = false,
  } = {}) {
    const distance = Math.hypot(a-x, b-y);
    if (!distance || progress <= 0) return;
    const ux = (x+a)/2 - (b-y)/distance*bend;
    const uy = (y+b)/2 + (a-x)/distance*bend;
    const at = p => [(1-p)**2*x+2*p*(1-p)*ux+p*p*a,(1-p)**2*y+2*p*(1-p)*uy+p*p*b];
    context.save();
    context.strokeStyle = color;
    context.lineWidth = weight;
    context.globalAlpha = alpha;
    context.setLineDash(dash);
    context.beginPath();
    context.moveTo(x,y);
    for (let i = 1; i <= 24; i++) context.lineTo(...at(i/24*progress));
    context.stroke();
    context.setLineDash([]);
    function head(t, previous) {
      const [ex,ey] = at(t);
      const [px,py] = at(previous);
      const direction = Math.atan2(ey-py,ex-px);
      const length = moving ? 12 : 8;
      context.beginPath();
      context.moveTo(ex - length*Math.cos(direction-.46),ey - length*Math.sin(direction-.46));
      context.lineTo(ex,ey);
      context.lineTo(ex - length*Math.cos(direction+.46),ey - length*Math.sin(direction+.46));
      if (moving) {
        context.fillStyle = color;
        context.fill();
      }
      context.stroke();
    }
    if (progress>.035) head(progress,Math.max(0,progress-.02));
    if (twoWay) head(0,.02);
    context.restore();
    return at;
  }

  function edge([x,y], [a,b], rect) {
    if (!rect) return [x,y];
    const dx = a-x, dy = b-y;
    const scale = Math.min((rect[0]+5)/Math.abs(dx), (rect[1]+5)/Math.abs(dy), .46);
    return [x + dx*scale,y + dy*scale];
  }

  function connection(nodes, sizes, from, to, progress, options) {
    const start = nodes[from], end = nodes[to];
    const bend = from < to ? -23 : 23;
    return arrow(edge(start,end,sizes[from]),edge(end,start,sizes[to]),progress,{bend,...options});
  }

  function drawOverview(nodes, sizes) {
    const occupied = Object.entries(sizes).map(([id,[w,h]]) => [...nodes[id],w+8,h+6]);
    occupied.push([500,73,125,70], [...nodes.ship,45,19], [...nodes.ice,55,18],
      [nodes.patient[0],nodes.patient[1]+24,62,20]);
    const layer = [];
    for (const [i,link] of overviewLinks.entries()) {
      const {kind,from,to,numbers,twoWay} = link;
      const color = kind === "alert" ? red : kind === "physical" ? ink : blue;
      let bend = (i%2 ? 1 : -1)*(18+(i%3)*13);
      if (kind === "physical" && [from,to].includes("ship") && [from,to].includes("ice")) bend = -35;
      const at = connection(nodes,sizes,from,to,1,{color,twoWay,bend,weight:1.55,
        dash:kind === "physical" ? [] : [5,4],alpha:.85});
      if (at) layer.push({at,text:[...numbers].join("·"),color});
    }
    for (const [i,item] of overview.entries()) {
      if (!item.activity) continue;
      const [x,y] = nodes[item.activity];
      pulse([x,y], "operational",.2);
      layer.push({at:t=>[x-24-t*31,y+23+t*17],text:String(i+1),color:blue});
    }
    context.font = '600 15px "IBM Plex Mono", monospace';
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (const {at,text,color} of layer) {
      const w=context.measureText(text).width/2+5, h=10;
      let point=at(.5), leader;
      for (const offset of [[0,0],[0,20],[0,-20],[28,0],[-28,0],[24,32],[-24,32],[0,55]]) {
        const found = [.5,.37,.63,.24,.76,.14,.86].find(t=>{
          const [a,b]=at(t);
          const x=a+offset[0], y=b+offset[1];
          return x>w && x<width-w && y>h && y<height-h &&
            !occupied.some(([px,py,r,s])=>Math.abs(x-px)<w+r+4 && Math.abs(y-py)<h+s+4);
        });
        if (found === undefined) continue;
        const [a,b] = at(found);
        point = [a+offset[0],b+offset[1]];
        if (offset[0] || offset[1]) leader = [a,b];
        break;
      }
      const [x,y] = point;
      occupied.push([x,y,w,h]);
      if (leader) {
        context.beginPath();
        context.moveTo(...leader);
        context.lineTo(x,y);
        context.lineWidth=.85;
        context.strokeStyle=color;
        context.stroke();
      }
      context.fillStyle="#fafbf9";
      context.beginPath();
      context.roundRect(x-w,y-h,2*w,2*h,6);
      context.fill();
      context.strokeStyle=color;
      context.lineWidth=.85;
      context.stroke();
      context.fillStyle=color;
      context.fillText(text,x,y+.5);
    }
  }

  function airLeg(path, plan, options) {
    arrow(project(plan.pickup), project(plan.arrival), 1,
      {...options,bend:path === "ice" ? -30 : 26});
  }

  function route(path, nodes, plan, alpha, proposed) {
    const options = {color:ink, dash:proposed ? [7,5] : [], alpha, weight:proposed ? 1.5 : 2};
    if (path === "supply") {
      arrow(project(hospitalCargo),project(iceCare),1,{...options,bend:28});
      arrow(nodes.ice, nodes.ship, 1, {...options,bend:27});
      return;
    }
    if (path === "ice") arrow(nodes.ship, nodes.ice, 1, {...options,bend:10});
    const point = project(plan.pickup);
    arrow(path === "ice" ? nodes.ice : nodes.ship, point, 1, {...options,bend:8});
    airLeg(path,plan,options);
  }

  function drawMoving(mesh,pose,quality) {
    let layer = movingLayers.get(mesh);
    if (!layer) {
      const surface = document.createElement("canvas");
      layer = {surface,context:surface.getContext("2d")};
      movingLayers.set(mesh,layer);
    }
    const key = JSON.stringify([pose,quality]);
    if (layer.key !== key) {
      const localCamera = [...camera.slice(0,3),...pose.slice(0,3)];
      const raster = renderNPR([[mesh,pose]],localCamera,crop.width,crop.height,quality);
      if (layer.surface.width !== raster.width || layer.surface.height !== raster.height) {
        layer.surface.width = raster.width;
        layer.surface.height = raster.height;
      } else layer.context.clearRect(0,0,raster.width,raster.height);
      layer.context.drawImage(raster,0,0);
      layer.key = key;
    }
    const [x,y] = project(pose);
    context.drawImage(layer.surface,x-crop.width*.5,y-crop.height*.52,crop.width,crop.height);
  }

  return function draw(current, path, revised, overlay, reduced, isOverview, showAlternate) {
    const scene = sampleScene(current,path,revised || overlay === "proposed");
    const {plan} = scene;
    const destination = current.mission.destination ?? "hospital";
    const sceneElement = canvas.parentElement;
    const cssWidth = sceneElement.clientWidth || width;
    const cssHeight = sceneElement.clientHeight || height;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3*width/cssWidth, 3*height/cssHeight);
    const pixelWidth = Math.round(cssWidth*pixelRatio), pixelHeight = Math.round(cssHeight*pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context.imageSmoothingQuality = "high";
    }
    const displayScale = Math.max(pixelWidth/width, pixelHeight/height);
    const coastQuality = displayScale > 2.5 ? 3 : 2.5;
    const movingQuality = Math.min(2.6,Math.max(2,displayScale));
    // Supersample the cached coast separately from the smaller moving-object render.
    const coastKey = `${showAlternate}/${coastQuality}/${plan.mesh}`;
    if (baseKey !== coastKey) {
      const models = [...staticModels,...Object.entries(parked).filter(([mesh])=>mesh!==plan.mesh)];
      if (showAlternate) models.push(["hospital",destinations.hospitalB.model]);
      const base = renderNPR(models,camera,width,height,coastQuality);
      land.width = base.width;
      land.height = base.height;
      landContext.setTransform(coastQuality,0,0,coastQuality,0,0);
      drawBackground(landContext);
      landContext.resetTransform();
      landContext.drawImage(base,0,0);
      baseKey = coastKey;
    }
    context.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0);
    context.drawImage(land, 0, 0, width, height);
    drawMoving("icebreaker",scene.ice,movingQuality);
    drawMoving(plan.mesh,scene.aircraft,movingQuality);
    const nodes = {
      ship: project(shipCare), ice: project([scene.ice[0]-9, scene.ice[1], 6.4]),
      patient: project(scene.patient), aircraft: project(scene.aircraft),
    };
    const sx = width/cssWidth, sy = height/cssHeight;
    const sizes = Object.fromEntries(Object.entries(stations).map(([id,node])=>[id,[node.offsetWidth*sx/2,node.offsetHeight*sy/2]]));
    for (const [id,node] of Object.entries(stations)) {
      const [x,y] = node.dataset.position.split(",").map(Number);
      nodes[id] = [x,y];
      place(node, nodes[id]);
      node.dataset.participating = String(!isOverview && !overlay &&
        (current.beat.flows || []).some(flow => flow.from === id || flow.to === id));
      node.dataset.active = String((overlay ? "mrcc" : current.beat.focus) === id);
    }
    place(tags.patient, nodes.patient);
    tags.ship.hidden = current.patient.location === "Ship";
    place(tags.ship, project(hullLabels.ship));
    place(tags.ice, project([hullLabels.ice[0]+scene.ice[0]-18,hullLabels.ice[1]+scene.ice[1]-48,1]));
    tags.cargo.hidden = !scene.supplies;
    tags.cargo.dataset.airborne = String(current.beat.motion === "cargoAir");
    if (scene.supplies) place(tags.cargo, project(scene.supplies));
    if (isOverview) {
      const direct = flightPlan("direct",false);
      const ice = flightPlan("ice",false);
      Object.assign(nodes, {directPickup:project(direct.pickup),icePickup:project(ice.pickup),flight:project(direct.arrival)});
      drawOverview(nodes,sizes);
    } else if (overlay === "proposed") {
      route(path,nodes,plan,.7,true);
    } else if (!overlay) {
      if (current.beat.routes === "all") {
        for (const id of ["direct","ice","supply"]) {
          route(id,nodes,flightPlan(id,revised,destination),.31,true);
        }
      } else if (current.beat.routes === "active") {
        route(path,nodes,plan,.46,false);
      }
      if (current.mission.primaryDeclined && (current.beat.previewDestination || current.beat.compareDestinations)) {
        airLeg(path,flightPlan(path,false),{color:ink,dash:[5,5],alpha:.24,weight:1.55});
      }
      if (current.beat.previewDestination) {
        route(path,nodes,flightPlan(path,revised,current.beat.previewDestination),.55,true);
      }
      if (scene.transfer) {
        const [from,to,progress] = scene.transfer;
        arrow(project(from),project(to),progress,{color:ink,dash:[],bend:0});
      }
      for (const flow of current.beat.flows || []) {
        const progress = current.beat.holdFlows || reduced ? 1 : Math.min(1,current.progress*2.15);
        connection(nodes,sizes,flow.from,flow.to,progress,{color:flow.kind==="info" ? blue : red,
          weight:2.1,moving:true});
      }
      const {focus, pulse: pulseKind} = current.beat;
      if (nodes[focus] && (pulseKind || !stations[focus])) {
        const [x,y] = nodes[focus];
        const pulseY = stations[focus] ? y + sizes[focus][1] + 25 : y;
        pulse([x,pulseY],pulseKind,reduced ? .5 : current.progress % 1,focus === "aircraft" ? 20 : 7);
      }
    }
    root.dataset.camera = camera.join(",");
    root.dataset.patientPoint = nodes.patient.map(value=>value.toFixed(2)).join(",");
    root.dataset.aircraft = scene.aircraft.map(value=>value.toFixed(2)).join(",");
    root.dataset.aircraftModel = plan.mesh;
    root.dataset.icebreaker = scene.ice.map(value=>value.toFixed(2)).join(",");
    root.dataset.cargoPoint = scene.supplies ? project(scene.supplies).map(value=>value.toFixed(2)).join(",") : "";
  };
}
