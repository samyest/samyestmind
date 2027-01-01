import Foundation
import HealthKit

/// O que vai num pedido, no formato que /api/saude/apple já entende ("open-health-export/v1").
struct Lote {
    private(set) var leituras = 0
    private var metricas: [String: (unidade: String, dados: [[String: Any]])] = [:]
    private var sono: [[String: Any]] = []
    private var treinos: [[String: Any]] = []
    private(set) var apagados: [[String: Any]] = []

    var vazio: Bool { leituras == 0 && apagados.isEmpty }

    mutating func somar(_ amostra: HKSample) {
        if let q = amostra as? HKQuantitySample, let m = Conversao.medida(q.quantityType) {
            metricas[m.nome, default: (m.rotulo, [])].dados.append(Conversao.leitura(q, m))
        } else if let s = amostra as? HKCategorySample, let trecho = Conversao.sono(s) {
            sono.append(trecho)
        } else if let t = amostra as? HKWorkout {
            treinos.append(Conversao.treino(t))
        } else {
            return
        }
        leituras += 1
    }

    mutating func apagar(_ id: UUID, treino: Bool) {
        apagados.append(["id": id.uuidString, "type": treino ? "workouts" : "samples"])
    }

    func corpo() throws -> Data {
        try JSONSerialization.data(withJSONObject: [
            "schema": "open-health-export/v1",
            "metrics": metricas.map { ["name": $0.key, "units": $0.value.unidade, "data": $0.value.dados] as [String: Any] },
            "sleep": sono, "workouts": treinos, "deleted": apagados
        ] as [String: Any])
    }
}

enum Conversao {
    struct Medida {
        let tipo: HKQuantityTypeIdentifier
        let nome: String
        let unidade: HKUnit
        let rotulo: String
    }

    private static let porMinuto = HKUnit.count().unitDivided(by: .minute())

    static let medidas = [
        Medida(tipo: .stepCount, nome: "step_count", unidade: .count(), rotulo: "count"),
        Medida(tipo: .activeEnergyBurned, nome: "active_energy", unidade: .kilocalorie(), rotulo: "kcal"),
        Medida(tipo: .appleExerciseTime, nome: "apple_exercise_time", unidade: .minute(), rotulo: "min"),
        Medida(tipo: .restingHeartRate, nome: "resting_heart_rate", unidade: porMinuto, rotulo: "count/min"),
        Medida(tipo: .heartRate, nome: "heart_rate", unidade: porMinuto, rotulo: "count/min"),
        Medida(tipo: .heartRateVariabilitySDNN, nome: "heart_rate_variability", unidade: .secondUnit(with: .milli), rotulo: "ms"),
        Medida(tipo: .bodyMass, nome: "weight_body_mass", unidade: .gramUnit(with: .kilo), rotulo: "kg")
    ]

    static func medida(_ tipo: HKQuantityType) -> Medida? { medidas.first { $0.tipo.rawValue == tipo.identifier } }

    static func leitura(_ q: HKQuantitySample, _ m: Medida) -> [String: Any] {
        ["id": q.uuid.uuidString, "source": origem(q), "date": instante(q.startDate), "end": instante(q.endDate),
         "qty": q.quantity.doubleValue(for: m.unidade)]
    }

    /// "Na cama" não é sono: fica de fora.
    static func sono(_ s: HKCategorySample) -> [String: Any]? {
        guard s.categoryType.identifier == HKCategoryTypeIdentifier.sleepAnalysis.rawValue,
              let fase = HKCategoryValueSleepAnalysis(rawValue: s.value) else { return nil }
        let nome: String
        switch fase {
        case .asleepDeep: nome = "deep"
        case .asleepREM: nome = "rem"
        case .asleepCore: nome = "core"
        case .awake: nome = "awake"
        case .asleepUnspecified: nome = "asleep"
        default: return nil
        }
        return ["id": s.uuid.uuidString, "source": origem(s), "start": instante(s.startDate), "end": instante(s.endDate), "stage": nome]
    }

    static func treino(_ t: HKWorkout) -> [String: Any] {
        var r: [String: Any] = ["id": t.uuid.uuidString, "type": nome(t.workoutActivityType), "start": instante(t.startDate), "end": instante(t.endDate)]
        r["activeKcal"] = t.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie())
        let distancias: [HKQuantityTypeIdentifier] = [.distanceWalkingRunning, .distanceCycling, .distanceSwimming]
        r["distanceKm"] = distancias.lazy.compactMap { t.statistics(for: HKQuantityType($0))?.sumQuantity() }.first?.doubleValue(for: .meterUnit(with: .kilo))
        let batimento = t.statistics(for: HKQuantityType(.heartRate))
        r["avgHr"] = batimento?.averageQuantity()?.doubleValue(for: porMinuto)
        r["maxHr"] = batimento?.maximumQuantity()?.doubleValue(for: porMinuto)
        return r
    }

    private static func origem(_ s: HKSample) -> String {
        let r = s.sourceRevision
        return origem(pacote: r.source.bundleIdentifier, aparelho: r.productType, nome: r.source.name)
    }

    /// O nome do aparelho costuma ter o nome da pessoa ("Apple Watch de Ana"): vai só o modelo.
    /// O banco usa isso para preferir o relógio quando os dois contam os mesmos passos.
    static func origem(pacote: String, aparelho: String?, nome: String) -> String {
        guard pacote.hasPrefix("com.apple.") else { return nome }
        let pista = aparelho ?? nome
        if pista.localizedCaseInsensitiveContains("watch") { return "Apple Watch" }
        if pista.localizedCaseInsensitiveContains("iphone") { return "iPhone" }
        return "Apple"
    }

    static func instante(_ d: Date) -> String { d.ISO8601Format() }

    static func nome(_ tipo: HKWorkoutActivityType) -> String {
        switch tipo {
        case .traditionalStrengthTraining: return "Musculação"
        case .functionalStrengthTraining: return "Treino funcional"
        case .coreTraining: return "Abdômen"
        case .running: return "Corrida"
        case .walking: return "Caminhada"
        case .hiking: return "Trilha"
        case .cycling: return "Bicicleta"
        case .swimming: return "Natação"
        case .rowing: return "Remo"
        case .elliptical: return "Elíptico"
        case .soccer: return "Futebol"
        case .stairClimbing, .stairs, .stepTraining: return "Escada"
        case .jumpRope: return "Pular corda"
        case .cardioDance, .socialDance: return "Dança"
        case .boxing, .kickboxing: return "Boxe"
        case .martialArts: return "Artes marciais"
        case .basketball: return "Basquete"
        case .volleyball: return "Vôlei"
        case .tennis: return "Tênis"
        case .highIntensityIntervalTraining: return "HIIT"
        case .yoga: return "Ioga"
        case .pilates: return "Pilates"
        default: return "Treino"
        }
    }
}
