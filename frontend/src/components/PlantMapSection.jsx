import React, { useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { api } from '../api/client.js';

export default function PlantMapSection({ plantMapStats = [], viewerEmpNo }) {
  const [selectedZone, setSelectedZone] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [drillData, setDrillData] = useState(null);
  const [loading, setLoading] = useState(false);

  const statsMap = {};
  for (const z of plantMapStats) {
    statsMap[z.zone_id] = z;
  }

  function counts(zoneId) {
    return statsMap[zoneId] || { basic_certified: 0, advance_certified: 0 };
  }

  async function openDrilldown(zoneId, cat = 'all') {
    setSelectedZone(zoneId);
    setCategoryFilter(cat);
    setLoading(true);
    try {
      const res = await api.getPlantMapZone(zoneId, {
        category: cat,
        supervisor: viewerEmpNo,
      });
      setDrillData(res);
    } catch {
      setDrillData(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ent-card ent-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ent-page-header">
        <div>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <MapPin size={17} color="#0072CE" />
            TIEI Interactive Shop-Floor Plant Certification Map
          </h3>
          <p className="ent-page-sub">
            Click any shop-floor zone or Green (TPS Basics) / Orange (TPS Advance) badge to drill
            into zone certification metrics.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12 }}>
          <span className="badge badge-green">Green = TPS Basics (AE &amp; TL)</span>
          <span className="badge badge-orange">Orange = TPS Advance (GL, AM &amp; DM)</span>
        </div>
      </div>

      <div
        style={{
          width: '100%',
          overflowX: 'auto',
          background: '#F4F7FA',
          borderRadius: 8,
          border: '1px solid #E2E8F0',
          padding: 12,
        }}
      >
        <svg
          id="tiei-plant-layout-svg"
          viewBox="0 0 1100 505"
          style={{ width: '100%', minWidth: 780, height: 'auto', userSelect: 'none' }}
        >
          {/* Campus Roads */}
          <path
            d="M 90 100 L 215 100 L 215 15 L 800 15 L 800 155 L 985 155 L 985 495 L 90 495 Z"
            fill="#CBD5E1"
          />
          <rect x="90" y="95" width="905" height="400" fill="#CBD5E1" />
          <rect x="210" y="5" width="590" height="25" fill="#CBD5E1" />
          <rect x="780" y="5" width="215" height="160" fill="#CBD5E1" />
          <rect x="366" y="140" width="28" height="125" fill="#E2E8F0" />

          {/* Lane Markings */}
          <line x1="255" y1="18" x2="770" y2="18" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="12,8" />
          <line x1="115" y1="108" x2="115" y2="480" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="12,8" />
          <line x1="255" y1="18" x2="255" y2="95" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />
          <line x1="120" y1="242" x2="972" y2="242" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="12,8" />
          <line x1="120" y1="482" x2="760" y2="482" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="12,8" />
          <line x1="400" y1="158" x2="640" y2="158" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />
          <line x1="658" y1="25" x2="658" y2="240" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />
          <line x1="782" y1="25" x2="782" y2="150" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />
          <line x1="752" y1="245" x2="752" y2="475" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="12,8" />
          <line x1="705" y1="158" x2="965" y2="158" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />
          <line x1="785" y1="366" x2="972" y2="366" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10,8" />

          {/* Static Facility Buildings */}
          <rect x="135" y="130" width="84" height="34" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <text x="177" y="151" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">DINING</text>
          <rect x="219" y="130" width="26" height="90" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <rect x="135" y="164" width="84" height="56" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <text x="177" y="196" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">W/H</text>

          <rect x="245" y="176" width="110" height="44" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <rect x="394" y="176" width="110" height="44" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <rect x="504" y="176" width="122" height="44" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <text x="565" y="202" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">CAR PARKING</text>

          <rect x="688" y="176" width="276" height="44" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <text x="826" y="202" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">UTILITY (NORTH)</text>

          <rect x="515" y="34" width="115" height="110" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="3" />
          <text x="572" y="92" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#64748B">EMPTY SPACE</text>

          <rect x="802" y="14" width="162" height="130" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="3" />
          <text x="883" y="83" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#64748B">OPEN SPACE</text>

          <rect x="135" y="405" width="122" height="48" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" rx="2" />
          <text x="196" y="434" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#14243A">DOCK</text>

          {/* ZONE 1: NEW WAREHOUSE */}
          <g className="map-zone-group" onClick={() => openDrilldown('WAREHOUSE', 'all')}>
            <rect x="268" y="34" width="247" height="110" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <text x="391" y="64" textAnchor="middle" fontSize="13" fontWeight="700" fill="#14243A">NEW WAREHOUSE</text>
            <text x="391" y="80" textAnchor="middle" fontSize="10" fill="#64748B">Logistics, SCM, PC &amp; Stores</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('WAREHOUSE', 'basic'); }}>
              <rect x="303" y="95" width="84" height="27" rx="13.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.6" />
              <circle cx="318" cy="108.5" r="4" fill="#10B981" />
              <text x="352" y="112.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065F46">
                {counts('WAREHOUSE').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('WAREHOUSE', 'advance'); }}>
              <rect x="396" y="95" width="88" height="27" rx="13.5" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.6" />
              <circle cx="411" cy="108.5" r="4" fill="#F58220" />
              <text x="446" y="112.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#9A3412">
                {counts('WAREHOUSE').advance_certified} Adv
              </text>
            </g>
          </g>

          {/* ZONE 2: DOJO */}
          <g className="map-zone-group" onClick={() => openDrilldown('DOJO', 'all')}>
            <rect x="678" y="24" width="94" height="120" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <text x="725" y="52" textAnchor="middle" fontSize="13" fontWeight="700" fill="#14243A">DOJO</text>
            <text x="725" y="66" textAnchor="middle" fontSize="9" fill="#64748B">FST &amp; L&amp;D</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('DOJO', 'basic'); }}>
              <rect x="687" y="76" width="76" height="24" rx="12" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
              <circle cx="700" cy="88" r="3.8" fill="#10B981" />
              <text x="731" y="92" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">
                {counts('DOJO').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('DOJO', 'advance'); }}>
              <rect x="687" y="106" width="76" height="24" rx="12" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.5" />
              <circle cx="700" cy="118" r="3.8" fill="#F58220" />
              <text x="731" y="122" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#9A3412">
                {counts('DOJO').advance_certified} Adv
              </text>
            </g>
          </g>

          {/* ZONE 3: TNGA ASSY */}
          <g className="map-zone-group" onClick={() => openDrilldown('TNGA_ASSY', 'all')}>
            <rect x="135" y="262" width="122" height="143" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <text x="196" y="294" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#14243A">TNGA ASSY</text>
            <text x="196" y="310" textAnchor="middle" fontSize="9.5" fill="#64748B">Assy 1, 2, 3 &amp; Supply</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('TNGA_ASSY', 'basic'); }}>
              <rect x="148" y="324" width="96" height="27" rx="13.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.6" />
              <circle cx="163" cy="337.5" r="4" fill="#10B981" />
              <text x="203" y="341.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065F46">
                {counts('TNGA_ASSY').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('TNGA_ASSY', 'advance'); }}>
              <rect x="148" y="359" width="96" height="27" rx="13.5" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.6" />
              <circle cx="163" cy="372.5" r="4" fill="#F58220" />
              <text x="203" y="376.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#9A3412">
                {counts('TNGA_ASSY').advance_certified} Adv
              </text>
            </g>
          </g>

          {/* ZONE 4: GD MAIN PLANT */}
          <g className="map-zone-group" onClick={() => openDrilldown('GD', 'all')}>
            <rect x="257" y="262" width="388" height="191" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <rect x="262" y="414" width="44" height="39" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.2" />
            <text x="284" y="438" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#14243A">CR 2</text>
            <rect x="306" y="414" width="44" height="39" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.2" />
            <text x="328" y="438" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#14243A">CR 1</text>
            <rect x="352" y="294" width="26" height="159" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.2" />
            <text x="369" y="374" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#14243A" transform="rotate(-90 369 374)">
              Board Room
            </text>
            <rect x="378" y="405" width="96" height="48" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.2" />
            <text x="426" y="433" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">RECEPTION</text>

            <text x="511" y="300" textAnchor="middle" fontSize="21" fontWeight="800" fill="#14243A">GD</text>
            <text x="511" y="319" textAnchor="middle" fontSize="10.5" fontWeight="500" fill="#64748B">
              Machining, Assy, QC &amp; Support
            </text>

            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('GD', 'basic'); }}>
              <rect x="411" y="338" width="94" height="30" rx="15" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.8" />
              <circle cx="428" cy="353" r="4.5" fill="#10B981" />
              <text x="465" y="357.5" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#065F46">
                {counts('GD').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('GD', 'advance'); }}>
              <rect x="517" y="338" width="94" height="30" rx="15" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.8" />
              <circle cx="534" cy="353" r="4.5" fill="#F58220" />
              <text x="571" y="357.5" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9A3412">
                {counts('GD').advance_certified} Adv
              </text>
            </g>
          </g>

          <rect x="645" y="262" width="84" height="62" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
          <text x="687" y="289" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">VALUE</text>
          <text x="687" y="303" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">YARD</text>
          <rect x="645" y="324" width="84" height="50" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
          <text x="687" y="353" textAnchor="middle" fontSize="11" fontWeight="600" fill="#14243A">DINING</text>

          {/* ZONE 5: D CENTER */}
          <g className="map-zone-group" onClick={() => openDrilldown('D_CENTER', 'all')}>
            <rect x="645" y="374" width="84" height="79" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="3" />
            <text x="687" y="392" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#14243A">D CENTER</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('D_CENTER', 'basic'); }}>
              <rect x="651" y="400" width="72" height="21" rx="10.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.4" />
              <circle cx="662" cy="410.5" r="3.2" fill="#10B981" />
              <text x="692" y="414" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065F46">
                {counts('D_CENTER').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('D_CENTER', 'advance'); }}>
              <rect x="651" y="425" width="72" height="21" rx="10.5" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.4" />
              <circle cx="662" cy="435.5" r="3.2" fill="#F58220" />
              <text x="692" y="439" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#9A3412">
                {counts('D_CENTER').advance_certified} Adv
              </text>
            </g>
          </g>

          {/* ZONE 6: UTILITY */}
          <g className="map-zone-group" onClick={() => openDrilldown('UTILITY', 'all')}>
            <rect x="782" y="262" width="182" height="86" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <text x="873" y="286" textAnchor="middle" fontSize="13" fontWeight="700" fill="#14243A">UTILITY</text>
            <text x="873" y="301" textAnchor="middle" fontSize="9.5" fill="#64748B">Utility, Infra &amp; Safety</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('UTILITY', 'basic'); }}>
              <rect x="794" y="311" width="76" height="26" rx="13" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.6" />
              <circle cx="808" cy="324" r="3.8" fill="#10B981" />
              <text x="838" y="328" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">
                {counts('UTILITY').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('UTILITY', 'advance'); }}>
              <rect x="876" y="311" width="76" height="26" rx="13" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.6" />
              <circle cx="890" cy="324" r="3.8" fill="#F58220" />
              <text x="920" y="328" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#9A3412">
                {counts('UTILITY').advance_certified} Adv
              </text>
            </g>
          </g>

          {/* ZONE 7: TNGA M/C */}
          <g className="map-zone-group" onClick={() => openDrilldown('TNGA_MC', 'all')}>
            <rect x="782" y="382" width="182" height="108" fill="#FFFFFF" stroke="#334155" strokeWidth="1.8" rx="4" />
            <text x="873" y="410" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#14243A">TNGA M/C</text>
            <text x="873" y="426" textAnchor="middle" fontSize="9.5" fill="#64748B">Head, Block, Crank &amp; Maint</text>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('TNGA_MC', 'basic'); }}>
              <rect x="794" y="440" width="76" height="27" rx="13.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.6" />
              <circle cx="808" cy="453.5" r="3.8" fill="#10B981" />
              <text x="838" y="457.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">
                {counts('TNGA_MC').basic_certified} Basic
              </text>
            </g>
            <g className="map-pill-btn" onClick={(e) => { e.stopPropagation(); openDrilldown('TNGA_MC', 'advance'); }}>
              <rect x="876" y="440" width="76" height="27" rx="13.5" fill="#FFF7ED" stroke="#F58220" strokeWidth="1.6" />
              <circle cx="890" cy="453.5" r="3.8" fill="#F58220" />
              <text x="920" y="457.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#9A3412">
                {counts('TNGA_MC').advance_certified} Adv
              </text>
            </g>
          </g>
        </svg>
      </div>

      {/* Inline Drill-Through Panel */}
      {selectedZone && (
        <div
          style={{
            borderRadius: 10,
            border: '1px solid rgba(0,114,206,0.3)',
            background: '#F8FBFF',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div className="ent-page-header" style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-blue">Zone Drill-Through</span>
                <h4 className="ent-card-title">{drillData?.zone?.label || selectedZone}</h4>
              </div>
              <p className="ent-page-sub">
                {drillData?.zone?.sub_label || 'Department certification breakdown'} &middot; Total{' '}
                {drillData?.total_employees ?? 0} associates
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${categoryFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => openDrilldown(selectedZone, 'all')}
              >
                All Certified
              </button>
              <button
                type="button"
                className={`btn btn-sm ${categoryFilter === 'basic' ? 'btn-emerald' : 'btn-outline'}`}
                onClick={() => openDrilldown(selectedZone, 'basic')}
              >
                TPS Basics ({drillData?.basic_certified ?? 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${categoryFilter === 'advance' ? 'btn-orange' : 'btn-outline'}`}
                onClick={() => openDrilldown(selectedZone, 'advance')}
              >
                TPS Advance ({drillData?.advance_certified ?? 0})
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => {
                  setSelectedZone(null);
                  setDrillData(null);
                }}
                title="Close"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: 14, color: '#64748b' }}>Loading zone certification details...</div>
          ) : (
            <div className="grid-2col">
              <div className="ent-card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>
                  Working Areas in Zone
                </div>
                <div className="table-wrap" style={{ maxHeight: 220 }}>
                  <table className="ent-table">
                    <thead>
                      <tr>
                        <th>Area</th>
                        <th>Headcount</th>
                        <th>Basics Cert</th>
                        <th>Advance Cert</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(drillData?.area_summary || []).map((a) => (
                        <tr key={a.working_area}>
                          <td style={{ fontWeight: 600 }}>{a.working_area}</td>
                          <td className="tabular-nums">{a.total}</td>
                          <td className="tabular-nums" style={{ color: '#065f46', fontWeight: 600 }}>
                            {a.basic_certified} / {a.eligible_basic}
                          </td>
                          <td className="tabular-nums" style={{ color: '#9a3412', fontWeight: 600 }}>
                            {a.advance_certified} / {a.eligible_advance}
                          </td>
                        </tr>
                      ))}
                      {(drillData?.area_summary || []).length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ color: '#64748b', textAlign: 'center' }}>
                            No associates in this zone.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ent-card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>
                  Certified Associates ({drillData?.certified_associates?.length ?? 0})
                </div>
                <div className="table-wrap" style={{ maxHeight: 220 }}>
                  <table className="ent-table">
                    <thead>
                      <tr>
                        <th>Emp #</th>
                        <th>Associate</th>
                        <th>Role</th>
                        <th>Track</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(drillData?.certified_associates || []).map((c) => (
                        <tr key={`${c.id}-${c.cert_no}`}>
                          <td className="tabular-nums">{c.emp_no}</td>
                          <td style={{ fontWeight: 600 }}>{c.name}</td>
                          <td>{c.hierarchy_role}</td>
                          <td>
                            <span
                              className={`badge ${
                                c.tps_category === 'TPS Advance' ? 'badge-orange' : 'badge-green'
                              }`}
                            >
                              {c.tps_category}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {(drillData?.certified_associates || []).length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ color: '#64748b', textAlign: 'center' }}>
                            No certified associates in selected category yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
