package com.samyest.mind

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateGroupByDurationRequest
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.reflect.KClass

/**
 * Lê a Conexão Saúde e monta o pedido no formato que /api/saude/android já recebe do
 * HC Webhook (RFC 0008 e 0011). Cada tipo só é lido se a pessoa permitiu.
 */
class Leitura(contexto: Context) {
    private val cliente = HealthConnectClient.getOrCreate(contexto)
    private val fuso = ZoneId.systemDefault()

    suspend fun permitidas(): Set<String> = cliente.permissionController.getGrantedPermissions()

    fun leFechado(): Boolean = cliente.features.getFeatureStatus(
        HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND
    ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    fun aPedir(): Set<String> =
        if (leFechado()) TIPOS + HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND else TIPOS

    suspend fun pedido(dias: Long): JSONObject {
        val tem = permitidas()
        fun pode(tipo: KClass<out Record>) = HealthPermission.getReadPermission(tipo) in tem
        val agora = Instant.now()
        val hoje = LocalDate.now(fuso)
        val de = hoje.minusDays(dias - 1)
        val janela = TimeRangeFilter.between(de.atStartOfDay(fuso).toInstant(), agora)
        val corpo = JSONObject()

        // Total do dia já sem repetição entre relógio e celular.
        val totais = setOfNotNull(
            StepsRecord.COUNT_TOTAL.takeIf { pode(StepsRecord::class) },
            ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL.takeIf { pode(ActiveCaloriesBurnedRecord::class) },
            TotalCaloriesBurnedRecord.ENERGY_TOTAL.takeIf { pode(TotalCaloriesBurnedRecord::class) }
        )
        if (totais.isNotEmpty()) {
            val passos = JSONArray()
            val ativas = JSONArray()
            val gasto = JSONArray()
            cliente.aggregateGroupByPeriod(
                AggregateGroupByPeriodRequest(
                    metrics = totais,
                    timeRangeFilter = TimeRangeFilter.between(de.atStartOfDay(), LocalDateTime.now(fuso)),
                    timeRangeSlicer = Period.ofDays(1)
                )
            ).forEach { dia ->
                fun total(lista: JSONArray, campo: String, valor: Number?) {
                    if (valor != null) lista.put(
                        JSONObject().put(campo, valor).put("start_time", hora(dia.startTime)).put("end_time", hora(dia.endTime))
                    )
                }
                total(passos, "count", dia.result[StepsRecord.COUNT_TOTAL])
                total(ativas, "calories", dia.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories)
                total(gasto, "calories", dia.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories)
            }
            corpo.put("steps", passos).put("active_calories", ativas).put("total_calories", gasto)
        }

        // Médias de 10 minutos, um dia por vez: o mês cabe num pedido só.
        if (pode(HeartRateRecord::class)) {
            val batimentos = JSONArray()
            generateSequence(de) { it.plusDays(1) }.takeWhile { !it.isAfter(hoje) }.forEach { dia ->
                val comeco = dia.atStartOfDay(fuso).toInstant()
                val fim = minOf(dia.plusDays(1).atStartOfDay(fuso).toInstant(), agora)
                if (comeco < fim) cliente.aggregateGroupByDuration(
                    AggregateGroupByDurationRequest(
                        metrics = setOf(HeartRateRecord.BPM_AVG),
                        timeRangeFilter = TimeRangeFilter.between(comeco, fim),
                        timeRangeSlicer = Duration.ofMinutes(10)
                    )
                ).forEach { trecho ->
                    trecho.result[HeartRateRecord.BPM_AVG]?.let {
                        batimentos.put(JSONObject().put("bpm", it).put("time", hora(trecho.startTime)))
                    }
                }
            }
            corpo.put("heart_rate", batimentos)
        }

        if (pode(HeartRateVariabilityRmssdRecord::class)) {
            val variabilidade = JSONArray()
            ler(HeartRateVariabilityRmssdRecord::class, janela)
                .groupBy { it.time.epochSecond / 600 }
                .forEach { (trecho, lidos) ->
                    variabilidade.put(
                        JSONObject().put("rmssd_millis", lidos.map { it.heartRateVariabilityMillis }.average())
                            .put("time", hora(Instant.ofEpochSecond(trecho * 600)))
                    )
                }
            corpo.put("heart_rate_variability", variabilidade)
        }

        if (pode(RestingHeartRateRecord::class)) corpo.put("resting_heart_rate", JSONArray().apply {
            ler(RestingHeartRateRecord::class, janela).forEach {
                put(JSONObject().put("bpm", it.beatsPerMinute).put("time", hora(it.time)).origem(it.metadata))
            }
        })

        if (pode(WeightRecord::class)) corpo.put("weight", JSONArray().apply {
            ler(WeightRecord::class, janela).forEach {
                put(JSONObject().put("kilograms", it.weight.inKilograms).put("time", hora(it.time)).origem(it.metadata))
            }
        })

        if (pode(SleepSessionRecord::class)) corpo.put("sleep", JSONArray().apply {
            ler(SleepSessionRecord::class, janela).forEach { noite ->
                val fases = JSONArray()
                noite.stages.forEach {
                    fases.put(JSONObject().put("stage", it.stage).put("start_time", hora(it.startTime)).put("end_time", hora(it.endTime)))
                }
                put(
                    JSONObject().put("session_end_time", hora(noite.endTime))
                        .put("duration_seconds", Duration.between(noite.startTime, noite.endTime).seconds)
                        .put("stages", fases).origem(noite.metadata)
                )
            }
        })

        if (pode(ExerciseSessionRecord::class)) corpo.put("exercise", JSONArray().apply {
            val medidas = setOfNotNull(
                DistanceRecord.DISTANCE_TOTAL.takeIf { pode(DistanceRecord::class) },
                HeartRateRecord.BPM_AVG.takeIf { pode(HeartRateRecord::class) },
                HeartRateRecord.BPM_MAX.takeIf { pode(HeartRateRecord::class) }
            )
            ler(ExerciseSessionRecord::class, janela).forEach { treino ->
                val soma = if (medidas.isEmpty()) null else cliente.aggregate(
                    AggregateRequest(metrics = medidas, timeRangeFilter = TimeRangeFilter.between(treino.startTime, treino.endTime))
                )
                put(
                    JSONObject().put("type", treino.exerciseType)
                        .put("start_time", hora(treino.startTime)).put("end_time", hora(treino.endTime))
                        .put("duration_seconds", Duration.between(treino.startTime, treino.endTime).seconds)
                        .putOpt("title", treino.title)
                        .putOpt("distance_meters", soma?.get(DistanceRecord.DISTANCE_TOTAL)?.inMeters)
                        .putOpt("avg_heart_rate_bpm", soma?.get(HeartRateRecord.BPM_AVG))
                        .putOpt("max_heart_rate_bpm", soma?.get(HeartRateRecord.BPM_MAX))
                        .origem(treino.metadata)
                )
            }
        })
        return corpo
    }

    private suspend fun <T : Record> ler(tipo: KClass<T>, janela: TimeRangeFilter): List<T> {
        val tudo = mutableListOf<T>()
        var pagina: String? = null
        do {
            val lido = cliente.readRecords(ReadRecordsRequest(tipo, janela, pageToken = pagina))
            tudo += lido.records
            pagina = lido.pageToken
        } while (!pagina.isNullOrEmpty())
        return tudo
    }

    // O servidor tira o dia do fuso que vem no horário.
    private fun hora(t: Instant): String = FORMATO.format(t.atZone(fuso))
    private fun hora(t: LocalDateTime): String = FORMATO.format(t.atZone(fuso))

    private fun JSONObject.origem(m: Metadata) = put(
        "metadata", JSONObject().put("id", m.id).put("data_origin", m.dataOrigin.packageName)
            .apply { m.device?.let { put("device", JSONObject().put("type", it.type)) } }
    )

    companion object {
        private val FORMATO: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssxxx")

        val TIPOS: Set<String> = setOf(
            StepsRecord::class, ActiveCaloriesBurnedRecord::class, TotalCaloriesBurnedRecord::class, DistanceRecord::class,
            HeartRateRecord::class, RestingHeartRateRecord::class, HeartRateVariabilityRmssdRecord::class,
            SleepSessionRecord::class, ExerciseSessionRecord::class, WeightRecord::class
        ).map { HealthPermission.getReadPermission(it) }.toSet()
    }
}
