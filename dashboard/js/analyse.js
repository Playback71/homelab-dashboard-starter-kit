// js/analyse.js : v2026.12.27-1 : code of the Packet Analysis page for the classic, Aurora and Light styles (analyse.html,
// analyse-aurora.html, analyse-light.html) ; same logic as analyse-neon.html (which keeps its own code), no clock (js/clock.js),
// number cards in the classic format (.card with a Font Awesome icon)
// Reads /analyse-data/?ip=<ip>&dur=<s> (Nginx relay -> analysis service, see tools/analyse/README_ANALYSE.txt) ; ?ip=<ip> in the address starts the capture
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function octets(n){
  n=Number(n)||0;
  if(n>=1e9) return (n/1e9).toFixed(1)+" GB";
  if(n>=1e6) return (n/1e6).toFixed(1)+" MB";
  if(n>=1e3) return Math.round(n/1e3)+" KB";
  return n+" B";
}
function sevClasse(niv){return {CRIT:"r",WARN:"o",OK:"v",INFO:"i"}[niv]||"i";}

// (The clock at the top is handled by js/clock.js, like on the other classic pages)

// ====== Rendering ======
function rendre(data){
  clearInterval(window._cd);
  $("ip").value=data.ip||"";
  var ip=data.ip||"";
  var ts=(data.genere||"").slice(0,19).replace("T","_").replace(/:/g,"-"); // 2026-12-26_14-49-37
  var fname="cap_"+ip+(ts?("_"+ts):"")+".pcap";
  $("src-note").innerHTML='Capture <code>'+esc(data.pcap||"")+'</code> &middot; made '+esc((data.genere||"").replace("T"," ").slice(0,19))+' UTC'
    +' <a class="dl-cap" href="/analyse-data/?ip='+encodeURIComponent(ip)+'&dl=1" download="'+esc(fname)+'"><i class="fa-solid fa-download"></i> Download the .cap</a>'
    +' <a class="dl-cap" href="wiresharkopen://'+encodeURIComponent(ip)+'" title="Opens the .cap in Wireshark (link handler to install once on the PC: tools/analyse/wireshark-open-setup.sh)"><i class="fa-solid fa-up-right-from-square"></i> Open in Wireshark</a>';

  // Device line + verdict
  $("dev").innerHTML='Device <span class="ip">'+esc(data.ip)+'</span>'
    +'<span class="verdict '+esc(data.verdict)+'">'+esc(data.verdict)+'</span>';

  // Stats
  var r=data.resume||{};
  $("stats").innerHTML=
     carte_stat("c",r.domaines_uniques,"Unique domains","globe")
    +carte_stat("v",octets(r.octets_sortants_total),"Outgoing data","upload")
    +carte_stat(r.doh?"o":"g",r.doh?"YES":"no","Encrypted DNS","lock")
    +carte_stat("c",(r.requetes_dns_clair||0),"Plain DNS queries","warning")
    +carte_stat("c",(r.ports||[]).length,"Ports used","ethernet");

  // Rules (clickable: advice + details; WARN/CRIT open by default)
  var ADVICE={
    1:"Snort alerts about this device (read from Loki). An alert = traffic the IDS found suspicious.",
    2:"Domains or IPs of your watch list that the device contacted. Edit watchlist.txt on the analysis host to add some.",
    3:"Domains never seen for this device in the last 7 days. Check them if they are unexpected (new service, ads, recent app).",
    4:"Ports used outside the allow list (80/443/53/123/8006). An unusual port can be a service to allow... or to block. 8006 = Proxmox web interface (normal).",
    5:"Signs of encrypted DNS (DoH/DoT/DoQ): the device hides its DNS queries. The names are no longer visible in DNS, but the SNI of the connections stays visible.",
    6:"Destinations that receive a lot of data from this device. Useful to spot an abnormal upload.",
    7:"DNS queries sent to a resolver other than your firewall (e.g. 8.8.8.8). The device then bypasses your DNS filtering (pfBlockerNG...). Fix it in the device settings, or redirect port 53 to the firewall.",
    8:"Repeated connections to one destination at a very regular interval. This mechanical rhythm is typical of software that 'phones home' (C2/malware). Check it.",
    9:"Destinations found in a list of known threats (malicious domains/IPs). Refresh the lists with update-threats.sh on the analysis host."
  };
  var h="";
  (data.regles||[]).forEach(function(g){
    var open=(g.niveau==="WARN"||g.niveau==="CRIT");
    var els=(g.elements||[]);
    var det='<div class="al-det"><p class="al-advice">'+esc(ADVICE[g.regle]||"")+'</p>';
    if(els.length){
      var MAXEL=50;                      // safety: never show more than 50 lines (keeps the page fast)
      var aff=els.slice(0,MAXEL);
      det+='<ul class="al-els">';
      aff.forEach(function(e){
        var t;
        if(e && typeof e==="object"){
          if(e.port!==undefined) t=e.port+(e.connexions!==undefined?(" \u2014 "+e.connexions+" connection(s)"):"");
          else if(e.ip!==undefined) t=e.ip+(e.octets!==undefined?(" \u2014 "+octets(e.octets)):"");
          else t=JSON.stringify(e);
        } else { t=String(e); }
        det+='<li><code>'+esc(t)+'</code></li>';
      });
      if(els.length>MAXEL) det+='<li class="al-none">\u2026 and '+(els.length-MAXEL)+' more</li>';
      det+='</ul>';
    } else {
      det+='<p class="al-none">Nothing specific to list for this rule.</p>';
    }
    det+='</div>';
    h+='<div class="al'+(open?' ouvert':'')+'">'
      +'<div class="al-head"><span class="sev '+sevClasse(g.niveau)+'"></span>'
      +'<div class="txt"><b>R'+g.regle+' \u00b7 '+esc(g.nom)+' <span class="etatbadge '+esc(g.niveau)+'">'+esc(g.niveau)+'</span></b>'
      +'<span>'+esc(g.detail)+'</span></div>'
      +'<i class="fa-solid fa-chevron-down chev"></i></div>'
      +det+'</div>';
  });
  $("regles").innerHTML=h;
  var nreg=(data.regles||[]).length;
  if($("regles-h2")) $("regles-h2").innerHTML='<i class="fa-solid fa-bell"></i> Our '+nreg+' rules';
  Array.prototype.forEach.call(document.querySelectorAll('#regles .al'),function(el){
    el.querySelector('.al-head').addEventListener('click',function(){ el.classList.toggle('ouvert'); });
  });

  // Domains
  var dom=(data.domaines||[]);
  var t='<table><tr><th>Domain</th><th>Source</th><th>IP</th><th>Seen</th></tr>';
  if(!dom.length) t+='<tr><td colspan="4" class="note">No domain in this capture.</td></tr>';
  dom.forEach(function(d){
    var src=(d.source||[]).map(function(s){
      var cl=s==="DNS"?"dns":(s==="SNI"?"tls":"autre");
      return '<span class="pill2 '+cl+'">'+esc(s)+'</span>';
    }).join(" ");
    var tags="";
    if(d.doh) tags+='<span class="mtag doh">DoH</span>';
    if(d.surveille) tags+='<span class="mtag surv">WATCHED</span>';
    if(d.nouveau) tags+='<span class="mtag neuf">NEW</span>';
    t+='<tr><td><code>'+esc(d.domaine)+'</code>'+tags+'</td><td>'+src+'</td>'
      +'<td><code>'+esc((d.ips||[]).join(", "))+'</code></td><td>'+(d.vus||0)+'</td></tr>';
  });
  t+='</table>';
  $("tab-domaines").innerHTML=t;

  // Volume (with the domain known for the IP from the SNI of the same capture, otherwise a local label)
  var ipName={};
  (data.domaines||[]).forEach(function(d){ (d.ips||[]).forEach(function(x){ if(!ipName[x]) ipName[x]=d.domaine; }); });
  function nomIP(x){
    if(x.nom) return '<code>'+esc(x.nom)+'</code>';   // SNI domain or PTR name (from the engine)
    var a=x.ip;
    if(ipName[a]) return '<code>'+esc(ipName[a])+'</code>';
    if(a==="255.255.255.255" || /\.255$/.test(a)) return '<span class="muted">broadcast</span>';
    if(/^(22[4-9]|23[0-9])\./.test(a)) return '<span class="muted">multicast</span>';
    if(/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(a)) return '<span class="muted">local network</span>';
    return '<span class="muted">\u2014</span>';
  }
  function orgIP(x){
    if(x.org) return esc(x.org)+(x.asn?' <span class="muted">'+esc(x.asn)+'</span>':'');
    return '<span class="muted">\u2014</span>';
  }
  var v=(data.top_volume_sortant||[]);
  var tv='<table><tr><th>Destination (IP)</th><th>Domain / host</th><th>Owner (ASN)</th><th>Bytes out</th></tr>';
  if(!v.length) tv+='<tr><td colspan="4" class="note">No data.</td></tr>';
  v.forEach(function(x){tv+='<tr><td><code>'+esc(x.ip)+'</code></td><td>'+nomIP(x)+'</td><td>'+orgIP(x)+'</td><td>'+octets(x.octets)+'</td></tr>';});
  tv+='</table>';
  $("tab-volume").innerHTML=tv;
}

var ICO={globe:"fa-globe",upload:"fa-upload",lock:"fa-lock",warning:"fa-triangle-exclamation",ethernet:"fa-ethernet"};   // Font Awesome icons (the Aurora and Light styles recolor them)
// Number card in the format of the classic pages: .card, icon, title (h2), value (.number)
function carte_stat(cl,n,l,ico){
  return '<div class="card"><i class="fa-solid '+(ICO[ico]||"fa-circle")+'"></i><h2>'+esc(l)+'</h2><div class="number '+cl+'">'+esc(n)+'</div></div>';
}

// ====== Loading ======
function showErr(ip, msg){
  clearInterval(window._cd);
  if(ip) $("ip").value=ip;
  $("src-note").innerHTML='<span style="color:#ff4d4d">Error: '+esc(msg)+'</span>';
  $("dev").innerHTML='Device <span class="ip">'+esc(ip||"")+'</span>'
    +'<span class="verdict CRIT">ERROR</span>';
  $("stats").innerHTML="";
  $("regles").innerHTML='<div class="note">No analysis for this IP.</div>';
  $("tab-domaines").innerHTML="";
  $("tab-volume").innerHTML="";
}
function accueilVide(){
  $("src-note").innerHTML='Type the IP of a device above and click <b>Capture</b> to start an analysis.';
  $("dev").innerHTML="";
  $("stats").innerHTML="";
  $("regles").innerHTML='<div class="note">Waiting for a capture.</div>';
  $("tab-domaines").innerHTML="";
  $("tab-volume").innerHTML="";
}
function enCours(ip){
  var dur=parseInt(($("duree")&&$("duree").value)||"30",10); if(isNaN(dur)) dur=30;
  $("dev").innerHTML='Device <span class="ip">'+esc(ip)+'</span>'
    +'<span class="tag">capturing\u2026</span>';
  $("stats").innerHTML="";
  $("regles").innerHTML='<div class="note">Capturing\u2026</div>';
  $("tab-domaines").innerHTML="";
  $("tab-volume").innerHTML="";
  // Countdown of the chosen length, shown under the buttons
  clearInterval(window._cd);
  var reste=dur;
  function tick(){
    if(reste>0){
      $("src-note").innerHTML='Capturing <code>'+esc(ip)+'</code>\u2026 <b>'+reste+' s</b> left';
      $("prbar").style.width=Math.min(92,((dur-reste)/dur*100))+"%";
      reste--;
    } else {
      $("src-note").innerHTML='Capture of <code>'+esc(ip)+'</code> done \u2014 analysing\u2026';
      $("prbar").style.width="96%";
      clearInterval(window._cd);
    }
  }
  tick();
  window._cd=setInterval(tick,1000);
}
function montrerStop(on){ var s=$("stop"); if(s) s.style.display = on ? "" : "none"; }
function arreter(){
  if(window._ac){ try{ window._ac.abort(); }catch(e){} }
  clearInterval(window._cd);
  $("prbar").style.width="0";
  montrerStop(false);
  $("dev").innerHTML="";
  $("src-note").innerHTML='Stopped. Type an IP and click <b>Capture</b> to start again. (The capture already started on the firewall still finishes its time.)';
}
function charger(ip){
  var bar=$("prbar"); bar.style.width="35%";
  var dur=($("duree")&&$("duree").value)||"30";
  if(ip) $("ip").value=ip;                       // keep the requested IP on screen during the capture
  enCours(ip);
  window._ac = ("AbortController" in window) ? new AbortController() : null;
  montrerStop(true);                             // show the Stop button during the capture
  var opt={cache:"no-store"}; if(window._ac) opt.signal=window._ac.signal;
  return fetch("/analyse-data/?ip="+encodeURIComponent(ip)+"&dur="+encodeURIComponent(dur),opt)
    .then(function(res){ if(!res.ok) throw new Error("HTTP "+res.status); return res.json(); })
    .then(function(data){
      montrerStop(false);
      bar.style.width="100%"; setTimeout(function(){bar.style.width="0";},1200);
      if(data && data.erreur){
        showErr(ip, data.erreur + (data.interface ? (" (interface " + data.interface + ")") : ""));
      } else {
        rendre(data);
      }
    })
    .catch(function(e){
      montrerStop(false);
      if(e && e.name==="AbortError"){ return; }   // stopped on purpose: arreter() already reset the page
      bar.style.width="0";
      showErr(ip, "service unreachable \u2014 check the Nginx relay /analyse-data/ and the service on the analysis host (" + (e && e.message ? e.message : e) + ")");
    });
}

// ====== Events ======
$("go").addEventListener("click",function(){
  var ip=$("ip").value.trim(); if(!ip) return;
  var b=this; b.disabled=true; var html=b.innerHTML;
  b.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Capturing...';
  charger(ip).finally(function(){ b.disabled=false; b.innerHTML=html; });
});
$("recharger").addEventListener("click",function(){ var ip=$("ip").value.trim(); if(ip) charger(ip); });
$("stop").addEventListener("click",function(){ arreter(); });
if($("i180")) $("i180").addEventListener("click",function(){ var b=$("i180box"); if(b) b.hidden=!b.hidden; });

// At start
(function(){
  var p=new URLSearchParams(location.search).get("ip");
  if(p){ $("ip").value=p; charger(p); }   // IP in the address -> capture right away
  else { accueilVide(); }                  // otherwise, empty page
})();
