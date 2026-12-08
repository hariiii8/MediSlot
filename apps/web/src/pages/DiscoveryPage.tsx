import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

interface DiscoveredDoctor {
  doctorId: string;
  fullName: string;
  specialization: string;
  qualification: string | null;
  yearsOfExperience: number | null;
  hospitalId: string;
  hospitalName: string;
  branchId: string;
  branchName: string;
  hospitalDepartmentId: string;
  departmentName: string;
  consultationFeePaise: number;
}

export function DiscoveryPage() {
  const { getIdToken } = useAuth();
  const [search, setSearch] = useState('');
  const [doctors, setDoctors] = useState<DiscoveredDoctor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());

    setLoading(true);
    getIdToken()
      .then((token) =>
        fetch(`/api/v1/discovery/doctors?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
      )
      .then((res: Response) => res.json())
      .then((body: { success?: boolean; data?: { doctors?: DiscoveredDoctor[] } }) => {
        if (active && body.success) {
          setDoctors(body.data?.doctors ?? []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getIdToken, search]);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <h1 className="text-2xl font-bold text-[#3D2E22]">
          Discover Approved Hospitals &amp; Doctors
        </h1>
        <p className="mt-1 text-sm text-[#5C4638]/85">
          Only verified, active hospitals and branches are shown.
        </p>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search doctor name or specialization..."
          className="mt-4 w-full max-w-md rounded-2xl border border-amber-300/80 bg-white/90 px-4 py-2.5 text-sm text-[#3D2E22] outline-none focus:border-[#3D2E22]"
        />
      </div>

      {loading ? (
        <p className="text-sm text-[#5C4638]/75">Searching doctors...</p>
      ) : doctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-300 bg-white/70 p-8 text-center text-sm text-[#5C4638]">
          No active doctors matched your search.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {doctors.map((doc) => (
            <div
              key={`${doc.doctorId}-${doc.branchId}-${doc.hospitalDepartmentId}`}
              className="flex flex-col justify-between rounded-3xl border border-amber-200/70 bg-white/80 p-5 shadow-sm backdrop-blur-md"
            >
              <div>
                <span className="inline-block rounded-full bg-[#F8E7A2]/80 px-3 py-0.5 text-xs font-semibold text-[#3D2E22]">
                  {doc.departmentName}
                </span>
                <h2 className="mt-2 text-lg font-bold text-[#3D2E22]">{doc.fullName}</h2>
                <p className="text-sm font-medium text-[#5C4638]">{doc.specialization}</p>
                <p className="mt-1 text-xs text-[#5C4638]/80">
                  {doc.hospitalName} &middot; {doc.branchName}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-amber-200/60 pt-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-[#5C4638]/70">
                    Consultation Fee (Payable at Hospital)
                  </p>
                  <p className="text-sm font-bold text-[#3D2E22]">
                    ₹{(doc.consultationFeePaise / 100).toFixed(2)}
                  </p>
                </div>
                <Link
                  to={`/patient/book?hospitalId=${doc.hospitalId}&branchId=${doc.branchId}&hospitalDepartmentId=${doc.hospitalDepartmentId}&doctorId=${doc.doctorId}&doctorName=${encodeURIComponent(doc.fullName)}&consultationFeePaise=${doc.consultationFeePaise}`}
                  className="rounded-2xl bg-[#3D2E22] px-4 py-2 text-xs font-semibold text-[#FFF6D9] transition hover:bg-[#5C4638]"
                >
                  Select Slot
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
